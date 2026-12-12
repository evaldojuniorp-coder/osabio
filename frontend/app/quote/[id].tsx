import Feather from "@react-native-vector-icons/feather";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api, categoryLabel, Quote, TYPE_LABEL } from "@/src/api";
import { trackAdAction } from "@/src/interstitial-ad";
import { useQuoteActions } from "@/src/quote-actions";
import { makeStyles, useTheme } from "@/src/theme";

function RichText({ text, style, boldStyle }: { text: string; style: object; boldStyle: object }) {
  return (
    <Text style={style}>
      {text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
        part.startsWith("**") ? (
          <Text key={i} style={boldStyle}>{part.slice(2, -2)}</Text>
        ) : (
          part.replace(/\*/g, "")
        ),
      )}
    </Text>
  );
}

export default function QuoteDetail() {
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { id, explain } = useLocalSearchParams<{ id: string; explain?: string }>();
  const { share, save } = useQuoteActions();
  const countedView = useRef(false);

  const quote = useQuery({ queryKey: ["quote", id], queryFn: () => api<Quote>(`/quotes/${id}`) });
  const ai = useMutation({
    mutationFn: () => api<{ explanation: string }>(`/ai/explain/${id}`, { method: "POST" }),
  });
  const explanation = ai.data?.explanation ?? quote.data?.explanation;

  useEffect(() => {
    if (quote.data?.id && !countedView.current) {
      countedView.current = true;
      trackAdAction(1);
    }
  }, [quote.data?.id]);

  useEffect(() => {
    if (explain && quote.data && !quote.data.explanation && ai.isIdle) {
      trackAdAction(2);
      ai.mutate();
    }
  }, [explain, quote.data, ai]);

  const q = quote.data;
  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: insets.top + 4 }]}>
        <Pressable testID="quote-back-button" onPress={() => router.back()} style={styles.iconBtn} hitSlop={8}>
          <Feather name="arrow-left" size={22} color={colors.onSurface} />
        </Pressable>
        {q && (
          <Pressable testID="quote-detail-save" onPress={() => save(q)} style={styles.iconBtn} hitSlop={8}>
            <Feather name="bookmark" size={20} color={colors.onSurface} />
          </Pressable>
        )}
      </View>
      {quote.isLoading && <ActivityIndicator color={colors.brand} style={{ marginTop: 64 }} />}
      {quote.isError && <Text style={styles.err}>{(quote.error as Error).message}</Text>}
      {q && (
        <>
          <ScrollView contentContainerStyle={styles.content}>
            <Animated.View entering={FadeInDown.duration(500)}>
              <Text style={styles.mark}>“</Text>
              <Text style={styles.text} testID="quote-detail-text">{q.text}</Text>
              <View style={styles.line} />
              <Text style={styles.author} testID="quote-detail-author">{q.author}</Text>
              {q.source ? <Text style={styles.source} testID="quote-detail-source">{q.source}</Text> : null}
              <View style={styles.badges}>
                <Text style={styles.badge}>{TYPE_LABEL[q.type]}</Text>
                <Text style={styles.badge}>{categoryLabel(q.category)}</Text>
                {q.ai && <Text style={styles.badge}>Sugerida pela IA</Text>}
              </View>
            </Animated.View>

            <View style={styles.aiBox}>
              <View style={styles.aiHead}>
                <Feather name="zap" size={18} color={colors.brand} />
                <Text style={styles.aiTitle}>Aprender com esta frase</Text>
              </View>
              {explanation ? (
                <Animated.View entering={FadeIn}>
                  <RichText
                    text={explanation}
                    style={styles.aiText}
                    boldStyle={{ color: colors.brand, fontWeight: "700" }}
                  />
                </Animated.View>
              ) : ai.isPending ? (
                <View style={styles.aiLoading} testID="explain-loading">
                  <ActivityIndicator color={colors.brand} />
                  <Text style={styles.aiMuted}>A IA está refletindo...</Text>
                </View>
              ) : (
                <>
                  <Text style={styles.aiMuted}>
                    Contexto, significado e como aplicar no seu dia, explicados pela IA.
                  </Text>
                  {ai.isError && <Text style={styles.err}>{(ai.error as Error).message}</Text>}
                  <Pressable
                    testID="explain-quote-button"
                    onPress={() => {
                      trackAdAction(2);
                      ai.mutate();
                    }}
                    style={styles.explainBtn}
                  >
                    <Text style={styles.explainText}>Explicar com IA</Text>
                  </Pressable>
                </>
              )}
            </View>
          </ScrollView>
          <View style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>
            <Pressable
              testID="quote-detail-share"
              onPress={() => share(q)}
              style={({ pressed }) => [styles.shareBtn, pressed && { opacity: 0.85 }]}
            >
              <Feather name="instagram" size={18} color={colors.onBrandPrimary} />
              <Text style={styles.shareText}>Compartilhar nos Stories</Text>
            </Pressable>
          </View>
        </>
      )}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  header: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 12 },
  iconBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  content: { paddingHorizontal: 24, paddingTop: 16, paddingBottom: 24 },
  mark: { color: c.brand, fontSize: 72, fontFamily: "Georgia", lineHeight: 72, height: 48 },
  text: { color: c.onSurface, fontSize: 28, lineHeight: 40, fontFamily: "Georgia" },
  line: { width: 48, height: 2, backgroundColor: c.brand, marginVertical: 24 },
  author: { color: c.brand, fontSize: 18, fontWeight: "700" },
  source: { color: c.onSurfaceTertiary, fontSize: 15, fontStyle: "italic", marginTop: 4 },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 16 },
  badge: {
    color: c.onSurfaceTertiary,
    backgroundColor: c.surfaceTertiary,
    fontSize: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    overflow: "hidden",
  },
  aiBox: {
    marginTop: 32,
    padding: 16,
    borderRadius: 20,
    backgroundColor: c.surfaceSecondary,
    borderWidth: 1,
    borderColor: c.border,
    gap: 12,
  },
  aiHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  aiTitle: { color: c.onSurface, fontSize: 16, fontWeight: "700" },
  aiText: { color: c.onSurfaceSecondary, fontSize: 15, lineHeight: 23 },
  aiMuted: { color: c.muted, fontSize: 14, lineHeight: 20 },
  aiLoading: { flexDirection: "row", alignItems: "center", gap: 8 },
  explainBtn: {
    alignSelf: "flex-start",
    height: 44,
    paddingHorizontal: 20,
    borderRadius: 999,
    backgroundColor: c.brandTertiary,
    justifyContent: "center",
  },
  explainText: { color: c.onBrandTertiary, fontWeight: "700" },
  err: { color: c.onError, fontSize: 14, margin: 8 },
  footer: { paddingHorizontal: 24, paddingTop: 12, borderTopWidth: 1, borderTopColor: c.divider, backgroundColor: c.surface },
  shareBtn: {
    height: 52,
    borderRadius: 999,
    backgroundColor: c.brandPrimary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  shareText: { color: c.onBrandPrimary, fontSize: 16, fontWeight: "700" },
}));
