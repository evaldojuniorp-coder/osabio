import Feather from "@react-native-vector-icons/feather";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api, Quote } from "@/src/api";
import { QuoteCard } from "@/src/components/QuoteCard";
import { trackAdAction } from "@/src/interstitial-ad";
import { usesNativeTabs } from "@/src/navigation";
import { makeStyles, useTheme } from "@/src/theme";

type Result = { intro: string; results: { quote: Quote; why: string }[] };

const SUGGESTIONS = [
  "Me sinto ansioso hoje",
  "Preciso de motivação para o trabalho",
  "Terminei um relacionamento",
  "Quero coragem para recomeçar",
  "Frases de livros sobre o tempo",
  "Ditados sobre amizade",
];

function Thinking() {
  const styles = useStyles();
  const { colors } = useTheme();
  const o = useSharedValue(0.4);
  useEffect(() => {
    o.value = withRepeat(withTiming(1, { duration: 800 }), -1, true);
  }, [o]);
  const st = useAnimatedStyle(() => ({ opacity: o.value }));
  return (
    <Animated.View style={[styles.thinking, st]} testID="ai-loading">
      <Feather name="zap" size={18} color={colors.brand} />
      <Text style={styles.thinkingText}>A IA está refletindo...</Text>
    </Animated.View>
  );
}

export default function AiDiscover() {
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;
  const [prompt, setPrompt] = useState("");

  const discover = useMutation({
    mutationFn: (p: string) => api<Result>("/ai/discover", { method: "POST", body: { prompt: p } }),
  });

  const run = (p: string) => {
    if (p.trim().length < 2 || discover.isPending) return;
    trackAdAction(2);
    setPrompt(p);
    discover.mutate(p.trim());
  };

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Text style={styles.title}>Descobrir com IA</Text>
        <Text style={styles.sub}>Descreva um sentimento, situação ou tema.</Text>
        <View style={styles.inputRow}>
          <TextInput
            testID="ai-prompt-input"
            value={prompt}
            onChangeText={setPrompt}
            placeholder="Ex.: preciso de calma antes de uma prova"
            placeholderTextColor={colors.muted}
            style={styles.input}
            maxLength={400}
            returnKeyType="send"
            onSubmitEditing={() => run(prompt)}
          />
          <Pressable
            testID="ai-submit-button"
            onPress={() => run(prompt)}
            disabled={discover.isPending || prompt.trim().length < 2}
            style={[styles.send, (discover.isPending || prompt.trim().length < 2) && { opacity: 0.4 }]}
          >
            {discover.isPending ? (
              <ActivityIndicator color={colors.onBrandPrimary} />
            ) : (
              <Feather name="arrow-up" size={20} color={colors.onBrandPrimary} />
            )}
          </Pressable>
        </View>
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[styles.content, { paddingBottom: bottomChrome + 24 }]}
      >
        {!discover.data && !discover.isPending && (
          <>
            <Text style={styles.label}>Sugestões</Text>
            <View style={styles.suggestions}>
              {SUGGESTIONS.map((s, i) => (
                <Pressable
                  key={s}
                  testID={`ai-suggestion-${i}`}
                  onPress={() => run(s)}
                  style={({ pressed }) => [styles.suggestion, pressed && { opacity: 0.7 }]}
                >
                  <Feather name="message-circle" size={16} color={colors.brand} />
                  <Text style={styles.suggestionText}>{s}</Text>
                </Pressable>
              ))}
            </View>
          </>
        )}
        {discover.isPending && <Thinking />}
        {discover.isError && (
          <View style={styles.errorCard} testID="ai-error">
            <Text style={styles.errorText}>{(discover.error as Error).message}</Text>
            <Pressable testID="ai-retry-button" onPress={() => run(prompt)} style={styles.retry}>
              <Text style={styles.retryText}>Tentar novamente</Text>
            </Pressable>
          </View>
        )}
        {discover.data && !discover.isPending && (
          <Animated.View entering={FadeIn} style={{ gap: 12 }} testID="ai-results">
            {discover.data.intro ? <Text style={styles.intro}>{discover.data.intro}</Text> : null}
            {discover.data.results.map((r, i) => (
              <QuoteCard key={r.quote.id} quote={r.quote} index={i} note={r.why} />
            ))}
            <Pressable
              testID="ai-new-search-button"
              onPress={() => {
                discover.reset();
                setPrompt("");
              }}
              style={styles.retry}
            >
              <Text style={styles.retryText}>Nova descoberta</Text>
            </Pressable>
          </Animated.View>
        )}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  header: {
    paddingHorizontal: 24,
    paddingBottom: 16,
    backgroundColor: c.surface,
    borderBottomWidth: 1,
    borderBottomColor: c.divider,
  },
  title: { color: c.onSurface, fontSize: 28, fontWeight: "700" },
  sub: { color: c.muted, fontSize: 14, marginTop: 4, marginBottom: 12 },
  inputRow: { flexDirection: "row", gap: 8 },
  input: {
    flex: 1,
    height: 52,
    borderRadius: 12,
    paddingHorizontal: 16,
    backgroundColor: c.surfaceTertiary,
    color: c.onSurface,
    fontSize: 15,
    borderWidth: 1,
    borderColor: c.border,
  },
  send: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: c.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
  },
  content: { paddingHorizontal: 24, paddingTop: 16 },
  label: { color: c.muted, fontSize: 12, letterSpacing: 2, textTransform: "uppercase", marginBottom: 12 },
  suggestions: { gap: 8 },
  suggestion: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 52,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: c.surfaceSecondary,
    borderWidth: 1,
    borderColor: c.border,
  },
  suggestionText: { color: c.onSurfaceSecondary, fontSize: 15, flex: 1 },
  thinking: { flexDirection: "row", alignItems: "center", gap: 8, justifyContent: "center", marginTop: 48 },
  thinkingText: { color: c.brand, fontSize: 16 },
  intro: { color: c.onSurfaceSecondary, fontSize: 16, lineHeight: 24, fontFamily: "Georgia", fontStyle: "italic" },
  errorCard: { backgroundColor: c.error, borderRadius: 12, padding: 16, gap: 12 },
  errorText: { color: c.onError, fontSize: 14 },
  retry: {
    alignSelf: "center",
    height: 44,
    paddingHorizontal: 20,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: c.brand,
    justifyContent: "center",
    marginTop: 8,
  },
  retryText: { color: c.brand, fontWeight: "600" },
}));
