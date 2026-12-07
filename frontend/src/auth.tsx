import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";

import { api, setOnUnauthorized, setToken, User } from "@/src/api";
import { cancelDaily, scheduleDaily } from "@/src/notifications";
import { storage } from "@/src/utils/storage";

WebBrowser.maybeCompleteAuthSession();

const TOKEN_KEY = "auth_token";
type AuthRes = { session_token: string; user: User };

type Ctx = {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  setUser: (u: User) => void;
};

const AuthContext = createContext<Ctx | null>(null);

const extractSessionId = (url?: string | null) => url?.match(/[?#&]session_id=([^&#]+)/)?.[1] ?? null;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const usedIds = useRef(new Set<string>());

  const clear = useCallback(async () => {
    await storage.secureRemove(TOKEN_KEY);
    setToken(null);
    setUserState(null);
  }, []);

  const accept = useCallback(async (res: AuthRes) => {
    await storage.secureSet(TOKEN_KEY, res.session_token);
    setToken(res.session_token);
    setUserState(res.user);
  }, []);

  const exchange = useCallback(
    async (sessionId: string) => {
      if (usedIds.current.has(sessionId)) return;
      usedIds.current.add(sessionId);
      const res = await api<AuthRes>("/auth/session", { method: "POST", body: { session_id: sessionId } });
      await accept(res);
      if (Platform.OS === "web") {
        const url = new URL(window.location.href);
        url.searchParams.delete("session_id");
        url.hash = url.hash.replace(/session_id=[^&]+&?/, "").replace(/^#$/, "");
        window.history.replaceState(window.history.state, "", url.toString());
      }
    },
    [accept],
  );

  useEffect(() => {
    setOnUnauthorized(() => {
      clear();
    });
    (async () => {
      try {
        const initialUrl = Platform.OS === "web" ? window.location.href : await Linking.getInitialURL();
        const sid = extractSessionId(initialUrl);
        if (sid) {
          await exchange(sid);
          return;
        }
        const t = await storage.secureGet<string | null>(TOKEN_KEY, null);
        if (t) {
          setToken(t);
          setUserState(await api<User>("/auth/me"));
        }
      } catch {
        await clear();
      } finally {
        setLoading(false);
      }
    })();
  }, [clear, exchange]);

  // keep the next 7 daily notifications fresh on every launch
  useEffect(() => {
    if (user?.notify_enabled) scheduleDaily(user).catch(() => {});
  }, [user]);

  const login = async (email: string, password: string) =>
    accept(await api<AuthRes>("/auth/login", { method: "POST", body: { email, password } }));

  const register = async (name: string, email: string, password: string) =>
    accept(await api<AuthRes>("/auth/register", { method: "POST", body: { name, email, password } }));

  const loginWithGoogle = async () => {
    if (Platform.OS === "web") {
      const redirect = window.location.origin + "/";
      window.location.href = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirect)}`;
      return;
    }
    const redirect = Linking.createURL("");
    let captured: string | null = null;
    const sub = Linking.addEventListener("url", ({ url }) => {
      if (extractSessionId(url)) captured = url;
    });
    try {
      const result = await WebBrowser.openAuthSessionAsync(
        `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirect)}`,
        redirect,
      );
      const url = (result.type === "success" ? result.url : null) ?? captured ?? (await Linking.getInitialURL());
      const sid = extractSessionId(url);
      if (sid) await exchange(sid);
    } finally {
      sub.remove();
    }
  };

  const logout = async () => {
    api("/auth/logout", { method: "POST" }).catch(() => {});
    await cancelDaily().catch(() => {});
    await clear();
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, login, register, loginWithGoogle, logout, setUser: setUserState }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth outside AuthProvider");
  return ctx;
}
