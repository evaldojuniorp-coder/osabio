import Feather from "@react-native-vector-icons/feather";
import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api, CATEGORIES, Quote, TYPE_LABEL } from "@/src/api";
import { useAuth } from "@/src/auth";
import { AdBanner } from "@/src/components/AdBanner";
import { QuoteCard } from "@/src/components/QuoteCard";
import { usesNativeTabs } from "@/src/navigation";
import { HERO_IMAGE, useQuoteActions } from "@/src/quote-actions";
import { makeStyles, useTheme } from "@/src/theme";

export default function Home() {
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user } = useAuth();
  const { share, save } = useQuoteActions();
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;
  const topic = user?.topics[0] ?? "motivacao";

  const daily = useQuery({ queryKey: ["daily", user?.topics], queryFn: () => api<Quote>("/quotes/daily") });
  const feed = useQuery({
    queryKey: ["feed", topic],
    queryFn: () => api<Quote[]>(`/quotes?category=${topic}&limit=6`),
  });
  const q = daily.data;
  const firstName = user?.name.split(" ")[0] ?? "";

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <View>
          <Text style={styles.hello}>Olá, {firstName}</Text>
          <Text style={styles.brand}>Sábio</Text>
        </View>
        <Pressable testID="open-profile-button" onPress={() => router.push("/profile")} style={styles.avatar}>
          {user?.picture ? (
            <Image source={{ uri: user.picture }} style={styles.avatarImg} />
          ) : (
            <Text style={styles.avatarText}>{firstName.charAt(0).toUpperCase()}</Text>
          )}
        </Pressable>
      </View>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: bottomChrome + 24 }]}
        refreshControl={
          <RefreshControl
            tintColor={colors.brand}
            refreshing={daily.isRefetching}
            onRefresh={() => {
              daily.refetch();
              feed.refetch();
            }}
          />
        }
      >
        <Animated.View entering={FadeInDown.duration(500)} style={styles.hero} testID="daily-quote-card">
          <Image source={{ uri: HERO_IMAGE }} style={styles.fill} contentFit="cover" transition={300} />
          <LinearGradient colors={["rgba(13,13,13,0.35)", "rgba(13,13,13,0.95)"]} style={styles.fill} />
          <View style={styles.heroInner}>
            <Text style={styles.heroLabel}>FRASE DO DIA</Text>
            {daily.isLoading && <ActivityIndicator color={colors.brand} style={{ marginVertical: 48 }} />}
            {daily.isError && (
              <Pressable testID="daily-retry-button" onPress={() => daily.refetch()} style={{ paddingVertical: 32 }}>
                <Text style={styles.heroAuthor}>Não foi possível carregar. Tocar para tentar de novo.</Text>
              </Pressable>
            )}
            {q && (
              <Pressable testID="daily-quote-open" onPress={() => router.push(`/quote/${q.id}`)}>
                <Text style={styles.heroText} testID="daily-quote-text">“{q.text}”</Text>
                <Text style={styles.heroAuthor} testID="daily-quote-author">
                  — {q.author}
                  {q.source ? `, ${q.source}` : ""}
                </Text>
                <Text style={styles.heroType}>{TYPE_LABEL[q.type]}</Text>
              </Pressable>
            )}
            {q && (
              <View style={styles.heroActions}>
                <Pressable testID="daily-explain-button" style={styles.heroBtn} onPress={() => router.push(`/quote/${q.id}?explain=1`)}>
                  <Feather name="zap" size={16} color={colors.onBrandPrimary} />
                  <Text style={styles.heroBtnText}>Entender</Text>
                </Pressable>
                <Pressable testID="daily-save-button" style={styles.heroIcon} onPress={() => save(q)}>
                  <Feather name="bookmark" size={18} color={colors.onSurface} />
                </Pressable>
                <Pressable testID="daily-share-button" style={styles.heroIcon} onPress={() => share(q)}>
                  <Feather name="share-2" size={18} color={colors.onSurface} />
                </Pressable>
              </View>
            )}
          </View>
        </Animated.View>

        <Text style={styles.section}>Temas</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.chipRow}
          contentContainerStyle={styles.chipRowContent}
        >
          {CATEGORIES.map((c) => (
            <Pressable
              key={c.id}
              testID={`home-category-${c.id}`}
              style={styles.chip}
              onPress={() => router.push(`/explore?category=${c.id}`)}
            >
              <Text style={styles.chipText}>{c.label}</Text>
            </Pressable>
          ))}
        </ScrollView>

        <Pressable testID="home-ai-promo" onPress={() => router.push("/ai")} style={styles.aiCard}>
          <View style={styles.aiIcon}>
            <Feather name="zap" size={20} color={colors.onBrandTertiary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.aiTitle}>Descobrir com IA</Text>
            <Text style={styles.aiBody}>Conte como você está e receba frases que combinam com o momento.</Text>
          </View>
          <Feather name="chevron-right" size={20} color={colors.muted} />
        </Pressable>

        <Text style={styles.section}>Para você</Text>
        {feed.isLoading && <ActivityIndicator color={colors.brand} />}
        <View style={{ gap: 12 }}>
          {feed.data?.map((item, i) => <QuoteCard key={item.id} quote={item} index={i} />)}
        </View>
        <View style={{ marginTop: 24 }}>
          <AdBanner testID="home-ad-banner" />
        </View>
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 24,
    paddingBottom: 12,
    backgroundColor: c.surface,
    borderBottomWidth: 1,
    borderBottomColor: c.divider,
  },
  hello: { color: c.muted, fontSize: 13 },
  brand: { color: c.brand, fontSize: 28, fontFamily: "Georgia", fontWeight: "700" },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: c.brandTertiary,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderWidth: 1,
    borderColor: c.brandSecondary,
  },
  avatarImg: { width: 44, height: 44 },
  avatarText: { color: c.onBrandTertiary, fontSize: 18, fontWeight: "700" },
  content: { paddingHorizontal: 24, paddingTop: 16 },
  hero: { borderRadius: 20, overflow: "hidden", borderWidth: 1, borderColor: c.border, minHeight: 320 },
  fill: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  heroInner: { padding: 24, flex: 1, justifyContent: "flex-end" },
  heroLabel: { color: c.brand, fontSize: 12, letterSpacing: 3, fontWeight: "700", marginBottom: 16 },
  heroText: { color: c.onSurface, fontSize: 24, lineHeight: 34, fontFamily: "Georgia" },
  heroAuthor: { color: c.onSurfaceSecondary, fontSize: 14, marginTop: 16 },
  heroType: { color: c.muted, fontSize: 12, marginTop: 4 },
  heroActions: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 24 },
  heroBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: c.brandPrimary,
  },
  heroBtnText: { color: c.onBrandPrimary, fontWeight: "700", fontSize: 14 },
  heroIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(38,38,38,0.85)",
    alignItems: "center",
    justifyContent: "center",
  },
  section: { color: c.onSurface, fontSize: 20, fontWeight: "700", marginTop: 32, marginBottom: 12 },
  chipRow: { height: 56, flexGrow: 0, marginHorizontal: -24 },
  chipRowContent: { gap: 8, paddingHorizontal: 24, alignItems: "center" },
  chip: {
    height: 36,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: c.brandTertiary,
    justifyContent: "center",
    flexShrink: 0,
  },
  chipText: { color: c.onBrandTertiary, fontSize: 14 },
  aiCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 16,
    padding: 16,
    borderRadius: 20,
    backgroundColor: c.surfaceSecondary,
    borderWidth: 1,
    borderColor: c.brandSecondary,
  },
  aiIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: c.brandTertiary,
    alignItems: "center",
    justifyContent: "center",
  },
  aiTitle: { color: c.onSurface, fontSize: 16, fontWeight: "700" },
  aiBody: { color: c.onSurfaceTertiary, fontSize: 13, marginTop: 2, lineHeight: 18 },
}));
