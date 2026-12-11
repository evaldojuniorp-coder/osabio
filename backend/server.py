import asyncio
import json
import logging
import os
import random
import re
import secrets
import uuid
from contextlib import suppress
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import List, Optional

import bcrypt
import httpx
from dotenv import load_dotenv
from fastapi import APIRouter, FastAPI, HTTPException, Query, Request
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, EmailStr, Field
from pymongo import ASCENDING, IndexModel
from starlette.middleware.cors import CORSMiddleware

from google import genai
from google.genai import types
from seed_quotes import QUOTES

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

client = AsyncIOMotorClient(os.environ['MONGO_URL'])
db = client[os.environ['DB_NAME']]
GEMINI_MODEL = "gemini-3.5-flash-lite"
_gemini: Optional[genai.Client] = None


def gemini() -> genai.Client:
    # Created on first AI request so the rest of the API keeps working while the key is being configured.
    global _gemini
    if _gemini is None:
        _gemini = genai.Client(api_key=os.environ["GEMINI_API_KEY"])
    return _gemini

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

INDEXES: dict[str, list[IndexModel]] = {
    "users": [
        IndexModel([("email", ASCENDING)], name="email", unique=True),
        IndexModel([("user_id", ASCENDING)], name="user_id", unique=True),
    ],
    "user_sessions": [
        IndexModel([("session_token", ASCENDING)], name="session_token", unique=True),
        IndexModel([("user_id", ASCENDING)], name="user_id"),
        IndexModel([("expires_at", ASCENDING)], name="expires_ttl", expireAfterSeconds=0),
    ],
    "quotes": [
        IndexModel([("id", ASCENDING)], name="id", unique=True),
        IndexModel([("type", ASCENDING), ("category", ASCENDING)], name="type_cat"),
    ],
    "folders": [
        IndexModel([("id", ASCENDING)], name="id", unique=True),
        IndexModel([("user_id", ASCENDING)], name="user_id"),
    ],
}

CATEGORIES = [
    {"id": "motivacao", "label": "Motivação"},
    {"id": "reflexao", "label": "Reflexão"},
    {"id": "sabedoria", "label": "Sabedoria"},
    {"id": "vida", "label": "Vida"},
    {"id": "amor", "label": "Amor"},
    {"id": "amizade", "label": "Amizade"},
    {"id": "felicidade", "label": "Felicidade"},
    {"id": "sucesso", "label": "Sucesso"},
    {"id": "coragem", "label": "Coragem"},
    {"id": "tempo", "label": "Tempo"},
]
CATEGORY_IDS = {c["id"] for c in CATEGORIES}
TYPES = {"frase", "ditado", "livro"}


async def ensure_indexes() -> None:
    for collection, models in INDEXES.items():
        for model in models:
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:
                logger.error("ensure_indexes(%s.%s): %s", collection, model.document["name"], exc)


async def seed_quotes() -> None:
    for i, (text, author, source, qtype, cat) in enumerate(QUOTES):
        await db.quotes.update_one(
            {"id": f"q_{i:03d}"},
            {"$set": {"id": f"q_{i:03d}", "text": text, "author": author, "source": source,
                      "type": qtype, "category": cat, "ai": False}},
            upsert=True,
        )


app = FastAPI()


@app.get("/health", include_in_schema=False)
@app.head("/health", include_in_schema=False)
async def health():
    return {"status": "ok"}


api = APIRouter(prefix="/api")


# ---------- Models ----------
class Quote(BaseModel):
    id: str
    text: str
    author: str
    source: Optional[str] = None
    type: str
    category: str
    ai: bool = False
    explanation: Optional[str] = None


class User(BaseModel):
    user_id: str
    email: str
    name: str
    picture: Optional[str] = None
    topics: List[str] = []
    notify_enabled: bool = False
    notify_time: str = "08:00"


class RegisterIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class SessionIn(BaseModel):
    session_id: str


class PrefsIn(BaseModel):
    topics: Optional[List[str]] = None
    notify_enabled: Optional[bool] = None
    notify_time: Optional[str] = Field(default=None, pattern=r"^([01]\d|2[0-3]):[0-5]\d$")


class FolderIn(BaseModel):
    name: str = Field(min_length=1, max_length=40)


class FolderQuoteIn(BaseModel):
    quote_id: str


class DiscoverIn(BaseModel):
    prompt: str = Field(min_length=2, max_length=400)


# ---------- Auth helpers ----------
USER_PROJ = {"_id": 0, "password_hash": 0}


async def create_session(user_id: str) -> str:
    token = secrets.token_urlsafe(32)
    now = datetime.now(timezone.utc)
    await db.user_sessions.insert_one({
        "session_token": token, "user_id": user_id,
        "expires_at": now + timedelta(days=30), "created_at": now,
    })
    return token


async def current_user(request: Request) -> dict:
    auth = request.headers.get("Authorization", "")
    if not auth.startswith("Bearer "):
        raise HTTPException(401, "Não autenticado")
    sess = await db.user_sessions.find_one({"session_token": auth[7:]}, {"_id": 0})
    if not sess:
        raise HTTPException(401, "Sessão inválida")
    exp = sess["expires_at"]
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if exp < datetime.now(timezone.utc):
        raise HTTPException(401, "Sessão expirada")
    user = await db.users.find_one({"user_id": sess["user_id"]}, USER_PROJ)
    if not user:
        raise HTTPException(401, "Usuário não encontrado")
    return user


def new_user_doc(email: str, name: str, picture: Optional[str] = None) -> dict:
    return User(user_id=f"user_{uuid.uuid4().hex[:12]}", email=email, name=name, picture=picture).model_dump() | {
        "created_at": datetime.now(timezone.utc)}


@api.post("/auth/register")
async def register(body: RegisterIn):
    email = body.email.lower()
    if await db.users.find_one({"email": email}):
        raise HTTPException(400, "Este e-mail já está cadastrado")
    doc = new_user_doc(email, body.name.strip())
    doc["password_hash"] = bcrypt.hashpw(body.password.encode(), bcrypt.gensalt()).decode()
    await db.users.insert_one(doc)
    token = await create_session(doc["user_id"])
    return {"session_token": token, "user": User(**doc).model_dump()}


@api.post("/auth/login")
async def login(body: LoginIn):
    doc = await db.users.find_one({"email": body.email.lower()}, {"_id": 0})
    if not doc or not doc.get("password_hash") or not bcrypt.checkpw(body.password.encode(), doc["password_hash"].encode()):
        raise HTTPException(401, "E-mail ou senha incorretos")
    token = await create_session(doc["user_id"])
    return {"session_token": token, "user": User(**doc).model_dump()}


@api.post("/auth/session")
async def google_session(body: SessionIn):
    u1 = "https://www." + "googleapis.com" + "/oauth2/v3/userinfo"
    u2 = "https://oauth2." + "googleapis.com" + "/tokeninfo"
    async with httpx.AsyncClient(timeout=15) as http:
        r = await http.get(
            u1,
            headers={"Authorization": f"Bearer {body.session_id}"},
        )
        if r.status_code != 200:
            r = await http.get(
                u2,
                params={"id_token": body.session_id},
            )
    if r.status_code != 200:
        raise HTTPException(401, "Sessão Google inválida")
    data = r.json()
    email = data.get("email", "").lower()
    if not email:
        raise HTTPException(401, "E-mail não retornado pelo Google")
    doc = await db.users.find_one({"email": email}, {"_id": 0})
    if not doc:
        doc = new_user_doc(email, data.get("name") or email.split("@")[0], data.get("picture"))
        await db.users.insert_one(doc)
        doc.pop("_id", None)
    token = await create_session(doc["user_id"])
    return {"session_token": token, "user": User(**doc).model_dump()}

@api.get("/auth/me")
async def me(request: Request):
    return User(**await current_user(request)).model_dump()


@api.post("/auth/logout")
async def logout(request: Request):
    auth = request.headers.get("Authorization", "")
    if auth.startswith("Bearer "):
        await db.user_sessions.delete_one({"session_token": auth[7:]})
    return {"ok": True}


@api.put("/me/preferences")
async def update_prefs(body: PrefsIn, request: Request):
    user = await current_user(request)
    update = {k: v for k, v in body.model_dump().items() if v is not None}
    if "topics" in update:
        update["topics"] = [t for t in update["topics"] if t in CATEGORY_IDS]
    if update:
        await db.users.update_one({"user_id": user["user_id"]}, {"$set": update})
    return User(**(user | update)).model_dump()


# ---------- Quotes ----------
@api.get("/categories")
async def categories():
    return CATEGORIES


@api.get("/quotes", response_model=List[Quote])
async def list_quotes(q: Optional[str] = None, type: Optional[str] = None, category: Optional[str] = None,
                      skip: int = Query(0, ge=0), limit: int = Query(30, ge=1, le=500)):
    filt: dict = {"ai": False}  # AI suggestions stay private to discovery results, not the public catalog
    if type in TYPES:
        filt["type"] = type
    if category in CATEGORY_IDS:
        filt["category"] = category
    if q and q.strip():
        rx = {"$regex": re.escape(q.strip()), "$options": "i"}
        filt["$or"] = [{"text": rx}, {"author": rx}, {"source": rx}]
    docs = await db.quotes.find(filt, {"_id": 0}).sort([("ai", 1), ("id", 1)]).skip(skip).limit(limit).to_list(limit)
    return [Quote(**d) for d in docs]


async def personalized_pool(user: dict) -> list:
    filt = {"ai": False}
    if user.get("topics"):
        filt["category"] = {"$in": user["topics"]}
    docs = await db.quotes.find(filt, {"_id": 0}).sort("id", 1).to_list(500)
    return docs or await db.quotes.find({"ai": False}, {"_id": 0}).sort("id", 1).to_list(500)


@api.get("/quotes/daily", response_model=Quote)
async def daily_quote(request: Request):
    user = await current_user(request)
    pool = await personalized_pool(user)
    seed = int(datetime.now(timezone.utc).strftime("%Y%m%d")) + sum(map(ord, user["user_id"]))
    return Quote(**pool[seed % len(pool)])


@api.get("/quotes/upcoming", response_model=List[Quote])
async def upcoming_quotes(request: Request, count: int = Query(7, ge=1, le=30)):
    """Personalized quotes for the next scheduled daily notifications."""
    user = await current_user(request)
    pool = await personalized_pool(user)
    pick = [q for q in pool if q["category"] in ("motivacao", "reflexao", "coragem", "sabedoria", "vida")] or pool
    random.shuffle(pick)
    return [Quote(**d) for d in (pick * count)[:count]]


@api.get("/quotes/{quote_id}", response_model=Quote)
async def get_quote(quote_id: str):
    doc = await db.quotes.find_one({"id": quote_id}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "Frase não encontrada")
    return Quote(**doc)


# ---------- Folders ----------
def folder_out(doc: dict) -> dict:
    return {"id": doc["id"], "name": doc["name"], "quote_ids": doc.get("quote_ids", []),
            "count": len(doc.get("quote_ids", [])), "created_at": doc["created_at"]}


async def own_folder(folder_id: str, user: dict) -> dict:
    doc = await db.folders.find_one({"id": folder_id, "user_id": user["user_id"]}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "Coleção não encontrada")
    return doc


@api.get("/folders")
async def list_folders(request: Request):
    user = await current_user(request)
    docs = await db.folders.find({"user_id": user["user_id"]}, {"_id": 0}).sort("created_at", -1).to_list(200)
    return [folder_out(d) for d in docs]


@api.post("/folders")
async def create_folder(body: FolderIn, request: Request):
    user = await current_user(request)
    doc = {"id": f"f_{uuid.uuid4().hex[:12]}", "user_id": user["user_id"], "name": body.name.strip(),
           "quote_ids": [], "created_at": datetime.now(timezone.utc).isoformat()}
    await db.folders.insert_one(doc)
    return folder_out(doc)


@api.get("/folders/{folder_id}")
async def get_folder(folder_id: str, request: Request):
    doc = await own_folder(folder_id, await current_user(request))
    quotes = await db.quotes.find({"id": {"$in": doc.get("quote_ids", [])}}, {"_id": 0}).to_list(500)
    order = {qid: i for i, qid in enumerate(doc.get("quote_ids", []))}
    quotes.sort(key=lambda q: order.get(q["id"], 0))
    return folder_out(doc) | {"quotes": [Quote(**q).model_dump() for q in quotes]}


@api.patch("/folders/{folder_id}")
async def rename_folder(folder_id: str, body: FolderIn, request: Request):
    doc = await own_folder(folder_id, await current_user(request))
    await db.folders.update_one({"id": folder_id}, {"$set": {"name": body.name.strip()}})
    return folder_out(doc | {"name": body.name.strip()})


@api.delete("/folders/{folder_id}")
async def delete_folder(folder_id: str, request: Request):
    await own_folder(folder_id, await current_user(request))
    await db.folders.delete_one({"id": folder_id})
    return {"ok": True}


@api.post("/folders/{folder_id}/quotes")
async def add_to_folder(folder_id: str, body: FolderQuoteIn, request: Request):
    await own_folder(folder_id, await current_user(request))
    if not await db.quotes.find_one({"id": body.quote_id}):
        raise HTTPException(404, "Frase não encontrada")
    await db.folders.update_one({"id": folder_id}, {"$addToSet": {"quote_ids": body.quote_id}})
    return folder_out(await db.folders.find_one({"id": folder_id}, {"_id": 0}))


@api.delete("/folders/{folder_id}/quotes/{quote_id}")
async def remove_from_folder(folder_id: str, quote_id: str, request: Request):
    await own_folder(folder_id, await current_user(request))
    await db.folders.update_one({"id": folder_id}, {"$pull": {"quote_ids": quote_id}})
    return folder_out(await db.folders.find_one({"id": folder_id}, {"_id": 0}))


# ---------- AI ----------
GROQ_MODELS = [
    "openai/gpt-oss-120b",
    "openai/gpt-oss-20b",
]
CLOUDFLARE_MODEL = "@cf/meta/llama-3.1-8b-instruct-fast"


async def _call_gemini(system: str, prompt: str, json_mode: bool = False) -> str:
    if not os.environ.get("GEMINI_API_KEY"):
        raise ValueError("GEMINI_API_KEY não configurada")
    response = await gemini().aio.models.generate_content(
        model=GEMINI_MODEL,
        contents=prompt,
        config=types.GenerateContentConfig(
            system_instruction=system,
            temperature=0.4,
            response_mime_type="application/json" if json_mode else None,
        ),
    )
    if not response.text:
        raise ValueError("empty gemini response")
    return response.text


async def _call_groq(model_name: str, system: str, prompt: str, json_mode: bool = False) -> str:
    api_key = os.environ.get("GROQ_API_KEY")
    if not api_key:
        raise ValueError("GROQ_API_KEY não configurada")
    payload: dict = {
        "model": model_name,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": prompt},
        ],
        "temperature": 0.4,
    }
    if json_mode:
        payload["response_format"] = {"type": "json_object"}
    groq_endpoint = "https://" + "api." + "groq.com" + "/openai/v1/chat/completions"
    async with httpx.AsyncClient(timeout=20) as http:
        r = await http.post(
            groq_endpoint,
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            json=payload,
        )
        r.raise_for_status()
        data = r.json()
    text = data["choices"][0]["message"]["content"]
    if not text:
        raise ValueError("empty groq response")
    return text


async def _call_cloudflare(system: str, prompt: str, json_mode: bool = False) -> str:
    account_id = os.environ.get("CLOUDFLARE_ACCOUNT_ID")
    api_token = os.environ.get("CLOUDFLARE_API_TOKEN")
    if not account_id or not api_token:
        raise ValueError("Cloudflare Workers AI não configurada")
    cf_endpoint = (
        "https://"
        + "api."
        + "cloudflare.com"
        + f"/client/v4/accounts/{account_id}/ai/run/{CLOUDFLARE_MODEL}"
    )
    payload: dict = {
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": prompt},
        ],
        "max_tokens": 1200,
    }
    if json_mode:
        payload["response_format"] = {"type": "json_object"}
    async with httpx.AsyncClient(timeout=25) as http:
        r = await http.post(
            cf_endpoint,
            headers={
                "Authorization": f"Bearer {api_token}",
                "Content-Type": "application/json",
            },
            json=payload,
        )
        r.raise_for_status()
        data = r.json()
    text = data.get("result", {}).get("response", "")
    if isinstance(text, dict):
        text = json.dumps(text, ensure_ascii=False)
    if not text:
        raise ValueError("empty cloudflare response")
    return text
    
async def generate(system: str, prompt: str, json_mode: bool = False) -> str:
    errors: list[str] = []
    # 1ª tentativa: Google Gemini
    try:
        return await _call_gemini(system, prompt, json_mode=json_mode)
    except Exception as exc:
        logger.warning("Gemini falhou, tentando Groq fallback: %s", exc)
        errors.append(f"gemini: {exc}")

    # 2ª e 3ª tentativas: Groq 120B e Groq 20B
    for groq_model in GROQ_MODELS:
        try:
            return await _call_groq(groq_model, system, prompt, json_mode=json_mode)
        except Exception as exc:
            logger.warning("Groq (%s) falhou: %s", groq_model, exc)
            errors.append(f"{groq_model}: {exc}")

    # 4ª tentativa: Cloudflare Workers AI (10.000 Neurons/dia grátis)
    try:
        return await _call_cloudflare(system, prompt, json_mode=json_mode)
    except Exception as exc:
        logger.warning("Cloudflare falhou: %s", exc)
        errors.append(f"cloudflare: {exc}")

    raise RuntimeError("Todos os provedores de IA falharam: " + " | ".join(errors))


DISCOVER_SYSTEM = (
    "Você é um curador literário especialista em frases, ditados populares e citações de livros. "
    "Responda SEMPRE em português do Brasil, revisando cuidadosamente a ortografia. Dado o sentimento ou situação do usuário,mantendo exatamente o texto original e consagrado de ditados populares e citações, sugira 7 frases REAIS e "
    "verificáveis, com atribuição correta (autor e, se for de livro, o título). Nunca invente citações; se a autoria "
    "for incerta, use 'Atribuída a <nome>'. Para ditados use autor 'Ditado popular'. Responda apenas com JSON válido no formato: "
    '{"intro": "frase curta e acolhedora", "quotes": [{"text": "...", "author": "...", "source": "título do livro ou null", '
    '"type": "frase|ditado|livro", "category": "motivacao|reflexao|sabedoria|vida|amor|amizade|felicidade|sucesso|coragem|tempo", '
    '"why": "uma linha explicando por que combina"}]}'
)


def parse_json(text: str) -> dict:
    m = re.search(r"\{.*\}", text, re.S)
    if not m:
        raise ValueError("no json")
    return json.loads(m.group(0))


@api.post("/ai/discover")
async def ai_discover(body: DiscoverIn, request: Request):
    await current_user(request)
    try:
        raw = await generate(DISCOVER_SYSTEM, body.prompt, json_mode=True)
        data = parse_json(raw)
    except Exception as exc:
        logger.error("ai_discover: %s", exc)
        raise HTTPException(502, "A IA não conseguiu responder agora. Tente novamente.")
    results = []
    for item in data.get("quotes", [])[:6]:
        text = (item.get("text") or "").strip()
        if not text:
            continue
        existing = await db.quotes.find_one({"text": text}, {"_id": 0})
        if existing:
            q = existing
        else:
            raw_source = item.get("source")
            if isinstance(raw_source, str):
                raw_source = raw_source.strip()
                if raw_source.lower() in ("null", "none", "n/a", "desconhecido", ""):
                    raw_source = None
            q = Quote(
                id=f"ai_{uuid.uuid4().hex[:12]}", text=text, author=(item.get("author") or "Autor desconhecido").strip(),
                source=raw_source or None,
                type=item.get("type") if item.get("type") in TYPES else "frase",
                category=item.get("category") if item.get("category") in CATEGORY_IDS else "reflexao", ai=True,
            ).model_dump()
            await db.quotes.insert_one(dict(q))
        results.append({"quote": Quote(**q).model_dump(), "why": item.get("why", "")})
    return {"intro": data.get("intro", ""), "results": results}


EXPLAIN_SYSTEM = (
    "Você é um professor de filosofia e literatura que explica frases de forma clara, calorosa e concisa, "
    "em português do Brasil. Estruture em 3 partes curtas com títulos em negrito markdown: **Contexto** (quem disse/onde), "
    "**Significado** e **Como aplicar hoje** (1-2 sugestões práticas). Máximo de 160 palavras. Sem emojis."
)


@api.post("/ai/explain/{quote_id}")
async def ai_explain(quote_id: str, request: Request):
    await current_user(request)
    doc = await db.quotes.find_one({"id": quote_id}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "Frase não encontrada")
    if doc.get("explanation"):
        return {"explanation": doc["explanation"]}
    src = f" ({doc['source']})" if doc.get("source") else ""
    try:
        text = await generate(EXPLAIN_SYSTEM, f'Explique: "{doc["text"]}" — {doc["author"]}{src}')
    except Exception as exc:
        logger.error("ai_explain: %s", exc)
        raise HTTPException(502, "A IA não conseguiu responder agora. Tente novamente.")
    await db.quotes.update_one({"id": quote_id}, {"$set": {"explanation": text.strip()}})
    return {"explanation": text.strip()}


app.include_router(api)
app.add_middleware(CORSMiddleware, allow_credentials=True, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


@app.on_event("startup")
async def startup():
    app.state.index_task = asyncio.create_task(ensure_indexes())
    await seed_quotes()


@app.on_event("shutdown")
async def shutdown_db_client():
    app.state.index_task.cancel()
    with suppress(asyncio.CancelledError):
        await app.state.index_task
    client.close()
