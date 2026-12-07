"""Sábio API regression tests: auth, quotes, preferences, folders, AI."""
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
CREDS = {"email": "teste@sabio.app", "password": "teste123"}


def _register():
    email = f"test_{uuid.uuid4().hex[:8]}@sabio.app"
    r = requests.post(f"{API}/auth/register", json={"name": "TEST_User", "email": email, "password": "secret12"})
    assert r.status_code == 200, r.text
    return r.json()


@pytest.fixture(scope="module")
def token():
    r = requests.post(f"{API}/auth/login", json=CREDS)
    if r.status_code != 200:
        pytest.skip("login failed")
    return r.json()["session_token"]


def H(t):
    return {"Authorization": f"Bearer {t}"}


# --- Auth ---
class TestAuth:
    def test_login_ok(self):
        r = requests.post(f"{API}/auth/login", json=CREDS)
        assert r.status_code == 200
        d = r.json()
        assert d["session_token"] and d["user"]["email"] == CREDS["email"]
        assert "password_hash" not in d["user"]

    def test_login_wrong_password(self):
        r = requests.post(f"{API}/auth/login", json={"email": CREDS["email"], "password": "wrong!!"})
        assert r.status_code == 401

    def test_register_me_logout(self):
        d = _register()
        t = d["session_token"]
        me = requests.get(f"{API}/auth/me", headers=H(t))
        assert me.status_code == 200 and me.json()["name"] == "TEST_User"
        dup = requests.post(f"{API}/auth/register", json={"name": "x", "email": d["user"]["email"], "password": "secret12"})
        assert dup.status_code == 400
        assert requests.post(f"{API}/auth/logout", headers=H(t)).status_code == 200
        assert requests.get(f"{API}/auth/me", headers=H(t)).status_code == 401

    def test_register_validation(self):
        r = requests.post(f"{API}/auth/register", json={"name": "x", "email": "bad", "password": "1"})
        assert r.status_code == 422

    def test_me_no_auth(self):
        assert requests.get(f"{API}/auth/me").status_code == 401


# --- Quotes ---
class TestQuotes:
    def test_list(self):
        r = requests.get(f"{API}/quotes")
        assert r.status_code == 200 and len(r.json()) > 0

    @pytest.mark.parametrize("t", ["frase", "ditado", "livro"])
    def test_type_filter(self, t):
        d = requests.get(f"{API}/quotes", params={"type": t}).json()
        assert len(d) > 0 and all(q["type"] == t for q in d)

    def test_category_filter(self):
        cats = requests.get(f"{API}/categories").json()
        cid = cats[0]["id"]
        d = requests.get(f"{API}/quotes", params={"category": cid}).json()
        assert len(d) > 0 and all(q["category"] == cid for q in d)

    def test_search_q(self):
        first = requests.get(f"{API}/quotes").json()[0]
        word = first["author"].split()[0]
        d = requests.get(f"{API}/quotes", params={"q": word}).json()
        assert any(q["id"] == first["id"] for q in d)
        assert requests.get(f"{API}/quotes", params={"q": "zzqqxxnotfound"}).json() == []

    def test_get_by_id(self):
        first = requests.get(f"{API}/quotes").json()[0]
        r = requests.get(f"{API}/quotes/{first['id']}")
        assert r.status_code == 200 and r.json()["text"] == first["text"]
        assert requests.get(f"{API}/quotes/nonexistent_x").status_code == 404

    def test_daily_upcoming(self, token):
        assert requests.get(f"{API}/quotes/daily").status_code == 401
        d = requests.get(f"{API}/quotes/daily", headers=H(token))
        assert d.status_code == 200 and d.json()["text"]
        u = requests.get(f"{API}/quotes/upcoming", headers=H(token), params={"count": 5})
        assert u.status_code == 200 and len(u.json()) == 5


# --- Preferences (on TEST_ user, not seeded account) ---
class TestPrefs:
    def test_prefs(self):
        t = _register()["session_token"]
        r = requests.put(f"{API}/me/preferences", headers=H(t),
                         json={"topics": ["amor", "bogus"], "notify_enabled": True, "notify_time": "21:30"})
        assert r.status_code == 200
        me = requests.get(f"{API}/auth/me", headers=H(t)).json()
        assert me["topics"] == ["amor"] and me["notify_enabled"] is True and me["notify_time"] == "21:30"
        assert requests.put(f"{API}/me/preferences", headers=H(t), json={"notify_time": "25:00"}).status_code == 422
        assert requests.put(f"{API}/me/preferences", headers=H(t), json={"notify_time": "8:00"}).status_code == 422
        # daily honors topics
        assert requests.get(f"{API}/quotes/daily", headers=H(t)).json()["category"] == "amor"
        # disable notify
        requests.put(f"{API}/me/preferences", headers=H(t), json={"notify_enabled": False, "topics": []})
        me = requests.get(f"{API}/auth/me", headers=H(t)).json()
        assert me["notify_enabled"] is False and me["topics"] == []


# --- Folders ---
class TestFolders:
    def test_crud_and_isolation(self):
        a = _register()["session_token"]
        b = _register()["session_token"]
        qid = requests.get(f"{API}/quotes").json()[0]["id"]
        f = requests.post(f"{API}/folders", headers=H(a), json={"name": "TEST_Folder"}).json()
        fid = f["id"]
        assert f["count"] == 0
        assert requests.post(f"{API}/folders", headers=H(a), json={"name": ""}).status_code == 422
        r = requests.post(f"{API}/folders/{fid}/quotes", headers=H(a), json={"quote_id": qid})
        assert r.status_code == 200 and r.json()["count"] == 1
        # idempotent add
        assert requests.post(f"{API}/folders/{fid}/quotes", headers=H(a), json={"quote_id": qid}).json()["count"] == 1
        assert requests.post(f"{API}/folders/{fid}/quotes", headers=H(a), json={"quote_id": "nope"}).status_code == 404
        g = requests.get(f"{API}/folders/{fid}", headers=H(a)).json()
        assert g["quotes"][0]["id"] == qid
        assert requests.patch(f"{API}/folders/{fid}", headers=H(a), json={"name": "TEST_Renamed"}).json()["name"] == "TEST_Renamed"
        assert any(x["id"] == fid for x in requests.get(f"{API}/folders", headers=H(a)).json())
        # isolation
        assert requests.get(f"{API}/folders/{fid}", headers=H(b)).status_code == 404
        assert requests.delete(f"{API}/folders/{fid}", headers=H(b)).status_code == 404
        assert requests.post(f"{API}/folders/{fid}/quotes", headers=H(b), json={"quote_id": qid}).status_code == 404
        assert requests.get(f"{API}/folders", headers=H(b)).json() == []
        # remove + delete
        assert requests.delete(f"{API}/folders/{fid}/quotes/{qid}", headers=H(a)).json()["count"] == 0
        assert requests.delete(f"{API}/folders/{fid}", headers=H(a)).status_code == 200
        assert requests.get(f"{API}/folders/{fid}", headers=H(a)).status_code == 404


# --- AI ---
class TestAI:
    def test_discover(self, token):
        r = requests.post(f"{API}/ai/discover", headers=H(token), json={"prompt": "Estou ansioso antes de uma prova"}, timeout=90)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["intro"] and len(d["results"]) >= 3
        q = d["results"][0]["quote"]
        assert q["id"] and q["text"] and q["author"]
        assert requests.get(f"{API}/quotes/{q['id']}").status_code == 200

    def test_discover_noauth(self):
        assert requests.post(f"{API}/ai/discover", json={"prompt": "oi oi"}).status_code == 401

    def test_explain_cached(self, token):
        qid = requests.get(f"{API}/quotes", params={"type": "ditado"}).json()[-1]["id"]
        r1 = requests.post(f"{API}/ai/explain/{qid}", headers=H(token), timeout=90)
        assert r1.status_code == 200 and len(r1.json()["explanation"]) > 50
        r2 = requests.post(f"{API}/ai/explain/{qid}", headers=H(token), timeout=30)
        assert r2.json()["explanation"] == r1.json()["explanation"]
        assert requests.post(f"{API}/ai/explain/nonexistent", headers=H(token)).status_code == 404
