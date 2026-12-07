import Feather from "@react-native-vector-icons/feather";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useState } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "@/src/auth";
import { makeStyles, useTheme } from "@/src/theme";

const BG =
  "https://images.unsplash.com/photo-1567095751004-aa51a2690368?crop=entropy&cs=srgb&fm=jpg&q=85&w=1200";

export default function Login() {
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { login, register, loginWithGoogle } = useAuth();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"form" | "google" | null>(null);

  const submit = async () => {
    setError(null);
    if (!email.trim() || password.length < 6 || (mode === "register" && !name.trim())) {
      setError("Preencha todos os campos. A senha precisa de ao menos 6 caracteres.");
      return;
    }
    setBusy("form");
    try {
      if (mode === "login") await login(email.trim(), password);
      else await register(name.trim(), email.trim(), password);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const google = async () => {
    setError(null);
    setBusy("google");
    try {
      await loginWithGoogle();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={styles.root}>
      <Image source={{ uri: BG }} style={styles.bg} contentFit="cover" />
      <LinearGradient colors={["rgba(13,13,13,0.2)", colors.surface]} locations={[0, 0.6]} style={styles.bg} />
      <KeyboardAwareScrollView
        bottomOffset={24}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 48, paddingBottom: insets.bottom + 24 }]}
      >
        <Animated.View entering={FadeInDown.duration(500)}>
          <Text style={styles.logo} testID="app-logo">Sábio</Text>
          <Text style={styles.tagline}>Frases que fazem pensar.{"\n"}Sabedoria que fica.</Text>
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(150).duration(500)} style={styles.card}>
          <View style={styles.tabs}>
            {(["login", "register"] as const).map((m) => (
              <Pressable
                key={m}
                testID={`auth-tab-${m}`}
                onPress={() => {
                  setMode(m);
                  setError(null);
                }}
                style={[styles.tab, mode === m && styles.tabActive]}
              >
                <Text style={[styles.tabText, mode === m && styles.tabTextActive]}>
                  {m === "login" ? "Entrar" : "Criar conta"}
                </Text>
              </Pressable>
            ))}
          </View>
          {mode === "register" && (
            <TextInput
              testID="register-name-input"
              style={styles.input}
              placeholder="Seu nome"
              placeholderTextColor={colors.muted}
              value={name}
              onChangeText={setName}
              autoComplete="name"
            />
          )}
          <TextInput
            testID="auth-email-input"
            style={styles.input}
            placeholder="E-mail"
            placeholderTextColor={colors.muted}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
          />
          <TextInput
            testID="auth-password-input"
            style={styles.input}
            placeholder="Senha (mín. 6 caracteres)"
            placeholderTextColor={colors.muted}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            returnKeyType="go"
            onSubmitEditing={submit}
          />
          {error && <Text style={styles.error} testID="auth-error">{error}</Text>}
          <Pressable
            testID="auth-submit-button"
            onPress={submit}
            disabled={!!busy}
            style={({ pressed }) => [styles.primary, pressed && { opacity: 0.85 }]}
          >
            {busy === "form" ? (
              <ActivityIndicator color={colors.onBrandPrimary} />
            ) : (
              <Text style={styles.primaryText}>{mode === "login" ? "Entrar" : "Criar minha conta"}</Text>
            )}
          </Pressable>
          <View style={styles.orRow}>
            <View style={styles.line} />
            <Text style={styles.or}>ou</Text>
            <View style={styles.line} />
          </View>
          <Pressable
            testID="google-login-button"
            onPress={google}
            disabled={!!busy}
            style={({ pressed }) => [styles.google, pressed && { opacity: 0.85 }]}
          >
            {busy === "google" ? (
              <ActivityIndicator color={colors.onSurfaceInverse} />
            ) : (
              <>
                <Feather name="chrome" size={18} color={colors.onSurfaceInverse} />
                <Text style={styles.googleText}>Continuar com Google</Text>
              </>
            )}
          </Pressable>
        </Animated.View>
      </KeyboardAwareScrollView>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  bg: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  scroll: { flexGrow: 1, paddingHorizontal: 24, justifyContent: "space-between", gap: 32 },
  logo: { color: c.brand, fontSize: 48, fontFamily: "Georgia", fontWeight: "700" },
  tagline: { color: c.onSurfaceSecondary, fontSize: 20, lineHeight: 28, marginTop: 8 },
  card: {
    backgroundColor: "rgba(26,26,26,0.88)",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: c.border,
    padding: 16,
    gap: 12,
  },
  tabs: { flexDirection: "row", backgroundColor: c.surfaceTertiary, borderRadius: 999, padding: 4 },
  tab: { flex: 1, height: 40, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  tabActive: { backgroundColor: c.brandTertiary },
  tabText: { color: c.muted, fontSize: 14, fontWeight: "600" },
  tabTextActive: { color: c.onBrandTertiary },
  input: {
    height: 52,
    borderRadius: 12,
    paddingHorizontal: 16,
    backgroundColor: c.surfaceTertiary,
    color: c.onSurface,
    fontSize: 16,
    borderWidth: 1,
    borderColor: c.border,
  },
  error: { color: c.onError, fontSize: 13 },
  primary: {
    height: 52,
    borderRadius: 999,
    backgroundColor: c.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryText: { color: c.onBrandPrimary, fontSize: 16, fontWeight: "700" },
  orRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  line: { flex: 1, height: 1, backgroundColor: c.border },
  or: { color: c.muted, fontSize: 12 },
  google: {
    height: 52,
    borderRadius: 999,
    backgroundColor: c.surfaceInverse,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  googleText: { color: c.onSurfaceInverse, fontSize: 16, fontWeight: "600" },
}));
