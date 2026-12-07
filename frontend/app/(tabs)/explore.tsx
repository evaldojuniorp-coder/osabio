import Feather from "@react-native-vector-icons/feather";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api, CATEGORIES, Quote } from "@/src/api";
import { AdBanner } from "@/src/components/AdBanner";
import { QuoteCard } from "@/src/components/QuoteCard";
import { usesNativeTabs } from "@/src/navigation";
import { makeStyles, useTheme } from "@/src/theme";

const TYPES = [
  { id: "", label: "Todos" },
  { id: "frase", label: "Frases" },
  { id: "ditado", label: "Ditados" },
  { id: "livro", label: "Livros" },
];

export default function Explore() {
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ category?: string }>();
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [category, setCategory] = useState(params.category ?? "");

  useEffect(() => {
    if (params.category) setCategory(params.category);
  }, [params.category]);

  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 350);
    return () => clearTimeout(t);
  }, [text]);

  const query = useQuery({
    queryKey: ["quotes", q, type, category],
    queryFn: () =>
      api<Quote[]>(
        `/quotes?limit=500&q=${encodeURIComponent(q)}&type=${type}&category=${category}`,
      ),
  });

  const clear = () => {
    setText("");
    setType("");
    setCategory("");
  };

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Text style={styles.title}>Explorar</Text>
        <View style={styles.search}>
          <Feather name="search" size={18} color={colors.muted} />
          <TextInput
            testID="explore-search-input"
            value={text}
            onChangeText={setText}
            placeholder="Buscar frase, autor ou livro"
            placeholderTextColor={colors.muted}
            style={styles.searchInput}
            returnKeyType="search"
            autoCorrect={false}
          />
          {text ? (
            <Pressable testID="explore-search-clear" onPress={() => setText("")} hitSlop={10}>
              <Feather name="x-circle" size={18} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow} contentContainerStyle={styles.chipRowContent}>
          {TYPES.map((t) => (
            <Pressable
              key={t.id || "all"}
              testID={`explore-type-${t.id || "all"}`}
              onPress={() => setType(t.id)}
              style={[styles.chip, type === t.id && styles.chipActive]}
            >
              <Text style={[styles.chipText, type === t.id && styles.chipTextActive]}>{t.label}</Text>
            </Pressable>
          ))}
          <View style={styles.sep} />
          {CATEGORIES.map((c) => (
            <Pressable
              key={c.id}
              testID={`explore-category-${c.id}`}
              onPress={() => setCategory(category === c.id ? "" : c.id)}
              style={[styles.chip, category === c.id && styles.chipActive]}
            >
              <Text style={[styles.chipText, category === c.id && styles.chipTextActive]}>{c.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
      <FlatList
        testID="explore-results-list"
        data={query.data ?? []}
        keyExtractor={(i) => i.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[styles.list, { paddingBottom: bottomChrome + 24 }]}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        renderItem={({ item, index }) => <QuoteCard quote={item} index={index} />}
        ListHeaderComponent={
          query.data && query.data.length > 0 ? (
            <Text style={styles.count} testID="explore-results-count">
              {query.data.length} {query.data.length === 1 ? "resultado" : "resultados"}
            </Text>
          ) : undefined
        }
        ListEmptyComponent={
          query.isLoading ? (
            <ActivityIndicator color={colors.brand} style={{ marginTop: 48 }} />
          ) : query.isError ? (
            <View style={styles.empty}>
              <Text style={styles.emptyText}>{(query.error as Error).message}</Text>
              <Pressable testID="explore-retry-button" style={styles.emptyBtn} onPress={() => query.refetch()}>
                <Text style={styles.emptyBtnText}>Tentar novamente</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.empty} testID="explore-empty">
              <Feather name="book-open" size={40} color={colors.muted} />
              <Text style={styles.emptyText}>Nenhuma frase encontrada</Text>
              <Pressable testID="explore-clear-filters" style={styles.emptyBtn} onPress={clear}>
                <Text style={styles.emptyBtnText}>Limpar filtros</Text>
              </Pressable>
            </View>
          )
        }
        ListFooterComponent={
          query.data && query.data.length > 0 ? (
            <View style={{ marginTop: 24 }}>
              <AdBanner variant={1} testID="explore-ad-banner" />
            </View>
          ) : undefined
        }
      />
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  header: { backgroundColor: c.surface, borderBottomWidth: 1, borderBottomColor: c.divider },
  title: { color: c.onSurface, fontSize: 28, fontWeight: "700", paddingHorizontal: 24, marginBottom: 12 },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 24,
    height: 48,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: c.surfaceTertiary,
    borderWidth: 1,
    borderColor: c.border,
  },
  searchInput: { flex: 1, color: c.onSurface, fontSize: 15, height: 48 },
  chipRow: { height: 56, flexGrow: 0 },
  chipRowContent: { gap: 8, paddingHorizontal: 24, alignItems: "center" },
  chip: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.surfaceSecondary,
    justifyContent: "center",
    flexShrink: 0,
  },
  chipActive: { borderColor: c.brand, backgroundColor: c.brandTertiary },
  chipText: { color: c.onSurfaceTertiary, fontSize: 13 },
  chipTextActive: { color: c.onBrandTertiary },
  sep: { width: 1, height: 24, backgroundColor: c.border, marginHorizontal: 4 },
  list: { paddingHorizontal: 24, paddingTop: 16 },
  count: { color: c.muted, fontSize: 12, marginBottom: 12 },
  empty: { alignItems: "center", gap: 12, marginTop: 64 },
  emptyText: { color: c.onSurfaceTertiary, fontSize: 15, textAlign: "center" },
  emptyBtn: { height: 44, paddingHorizontal: 20, borderRadius: 999, borderWidth: 1, borderColor: c.brand, justifyContent: "center" },
  emptyBtnText: { color: c.brand, fontWeight: "600" },
}));
