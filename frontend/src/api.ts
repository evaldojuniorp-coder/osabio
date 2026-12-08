const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL || "https://osabio.onrender.com";
const BASE = `${BACKEND_URL}/api`;


let token: string | null = null;
let onUnauthorized: () => void = () => {};

export const setToken = (t: string | null) => {
  token = t;
};
export const setOnUnauthorized = (fn: () => void) => {
  onUnauthorized = fn;
};

export async function api<T>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(BASE + path, {
      method: opts.method ?? "GET",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new Error("Sem conexão. Verifique sua internet.");
  }
  const data = await res.json().catch(() => null);
  if (res.status === 401 && token) onUnauthorized();
  if (!res.ok) {
    const d = data?.detail;
    throw new Error(typeof d === "string" ? d : "Dados inválidos. Revise os campos.");
  }
  return data as T;
}

export type QuoteType = "frase" | "ditado" | "livro";

export type Quote = {
  id: string;
  text: string;
  author: string;
  source?: string | null;
  type: QuoteType;
  category: string;
  ai: boolean;
  explanation?: string | null;
};

export type Folder = { id: string; name: string; quote_ids: string[]; count: number; created_at: string };

export type User = {
  user_id: string;
  email: string;
  name: string;
  picture?: string | null;
  topics: string[];
  notify_enabled: boolean;
  notify_time: string;
};

export const TYPE_LABEL: Record<QuoteType, string> = { frase: "Frase", ditado: "Ditado", livro: "Livro" };

export const CATEGORIES = [
  { id: "motivacao", label: "Motivação" },
  { id: "reflexao", label: "Reflexão" },
  { id: "sabedoria", label: "Sabedoria" },
  { id: "vida", label: "Vida" },
  { id: "amor", label: "Amor" },
  { id: "amizade", label: "Amizade" },
  { id: "felicidade", label: "Felicidade" },
  { id: "sucesso", label: "Sucesso" },
  { id: "coragem", label: "Coragem" },
  { id: "tempo", label: "Tempo" },
];

export const categoryLabel = (id: string) => CATEGORIES.find((c) => c.id === id)?.label ?? id;
