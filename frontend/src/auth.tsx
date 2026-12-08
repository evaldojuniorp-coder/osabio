import { makeRedirectUri } from "expo-auth-session";
import * as Google from "expo-auth-session/providers/google";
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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const usedTokens = useRef(new Set<string>());

    const redirectUri =
    Platform.OS === "web"
      ? window.location.origin
      : "com.googleusercontent.apps.321749841022-sm4qsnlsc8o251j7bcfqfkht06m7fb7p:/oauthredirect";

  const [, response, promptAsync] = Google.useAuthRequest({
    webClientId: "321749841022-r6tv61hekdm2icrdd37f6uil1is45giu.apps.googleusercontent.com",
    androidClientId: "321749841022-sm4qsnlsc8o251j7bcfqfkht06m7fb7p.apps.googleusercontent.com",
    redirectUri,
  });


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
    async (accessToken: string) => {
      if (usedTokens.current.has(accessToken)) return;
      usedTokens.current.add(accessToken);
      const res = await api<AuthRes>("/auth/session", {
        method: "POST",
        body: { session_id: accessToken },
      });
      await accept(res);
    },
    [accept],
  );

  useEffect(() => {
       if (response?.type === "success") {
      const token =
        response.authentication?.accessToken ||
        response.authentication?.idToken ||
        response.params?.access_token ||
        response.params?.id_token;
      if (token) {
        exchange(token).catch((err) => {
          console.error("Erro ao validar sessão Google:", err);
        });
      }
    }
 else if (response?.type === "error") {
      console.error("Erro OAuth Google:", response.error);
      if (Platform.OS === "web") alert("Erro Google OAuth: " + (response.error?.message || "Falha na autenticação"));
    }
  }, [response, exchange]);

  useEffect(() => {
    setOnUnauthorized(() => {
      clear();
    });
    (async () => {
      try {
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
  }, [clear]);

  useEffect(() => {
    if (user?.notify_enabled) scheduleDaily(user).catch(() => {});
  }, [user]);

  const login = async (email: string, password: string) =>
    accept(await api<AuthRes>("/auth/login", { method: "POST", body: { email, password } }));

  const register = async (name: string, email: string, password: string) =>
    accept(await api<AuthRes>("/auth/register", { method: "POST", body: { name, email, password } }));

  const loginWithGoogle = async () => {
    await promptAsync();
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
