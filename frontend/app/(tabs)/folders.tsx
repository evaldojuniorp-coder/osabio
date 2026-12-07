import Feather from "@react-native-vector-icons/feather";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, FlatList, Modal, Pressable, Text, TextInput, View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api, Folder } from "@/src/api";
import { usesNativeTabs } from "@/src/navigation";
import { useQuoteActions } from "@/src/quote-actions";
import { makeStyles, useTheme } from "@/src/theme";

export default function Folders() {
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const qc = useQueryClient();
  const { toast } = useQuoteActions();
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");

  const folders = useQuery({ queryKey: ["folders"], queryFn: () => api<Folder[]>("/folders") });
  const create = useMutation({
    mutationFn: () => api<Folder>("/folders", { method: "POST", body: { name: name.trim() } }),
    onSuccess: (f) => {
      qc.invalidateQueries({ queryKey: ["folders"] });
      setOpen(false);
      setName("");
      toast(`Coleção “${f.name}” criada`);
    },
    onError: (e: Error) => toast(e.message),
  });

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Text style={styles.title}>Coleções</Text>
        <Text style={styles.sub}>Organize suas frases favoritas em pastas.</Text>
      </View>
      <FlatList
        testID="folders-list"
        data={folders.data ?? []}
        numColumns={2}
        keyExtractor={(f) => f.id}
        columnWrapperStyle={{ gap: 12 }}
        contentContainerStyle={[styles.list, { paddingBottom: bottomChrome + 96 }]}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        onRefresh={() => folders.refetch()}
        refreshing={folders.isRefetching}
        renderItem={({ item, index }) => (
          <Animated.View entering={FadeInDown.delay(index * 50)} style={{ flex: 1 / 2 }}>
            <Pressable
              testID={`folder-card-${item.id}`}
              onPress={() => router.push(`/folder/${item.id}`)}
              style={({ pressed }) => [styles.card, pressed && { opacity: 0.8 }]}
            >
              <Feather name="folder" size={24} color={colors.brand} />
              <Text style={styles.cardName} numberOfLines={2}>{item.name}</Text>
              <Text style={styles.cardCount}>
                {item.count} {item.count === 1 ? "frase" : "frases"}
              </Text>
            </Pressable>
          </Animated.View>
        )}
        ListEmptyComponent={
          folders.isLoading ? (
            <ActivityIndicator color={colors.brand} style={{ marginTop: 48 }} />
          ) : (
            <View style={styles.empty} testID="folders-empty">
              <Feather name="folder-plus" size={44} color={colors.muted} />
              <Text style={styles.emptyText}>Crie sua primeira coleção de frases</Text>
            </View>
          )
        }
      />
      <Pressable
        testID="create-folder-fab"
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.fab, { bottom: bottomChrome + 16 }, pressed && { opacity: 0.85 }]}
      >
        <Feather name="plus" size={20} color={colors.onBrandPrimary} />
        <Text style={styles.fabText}>Nova coleção</Text>
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)} statusBarTranslucent>
        <KeyboardAvoidingView behavior="padding" style={styles.modalWrap}>
          <Pressable style={styles.backdrop} onPress={() => setOpen(false)} />
          <View style={styles.dialog} testID="create-folder-dialog">
            <Text style={styles.dialogTitle}>Nova coleção</Text>
            <TextInput
              testID="create-folder-input"
              autoFocus
              value={name}
              onChangeText={setName}
              placeholder="Nome da coleção"
              placeholderTextColor={colors.muted}
              style={styles.input}
              maxLength={40}
              onSubmitEditing={() => name.trim() && create.mutate()}
            />
            <View style={styles.dialogActions}>
              <Pressable testID="create-folder-cancel" onPress={() => setOpen(false)} style={styles.ghostBtn}>
                <Text style={styles.ghostText}>Cancelar</Text>
              </Pressable>
              <Pressable
                testID="create-folder-confirm"
                disabled={!name.trim() || create.isPending}
                onPress={() => create.mutate()}
                style={[styles.primaryBtn, !name.trim() && { opacity: 0.4 }]}
              >
                {create.isPending ? (
                  <ActivityIndicator color={colors.onBrandPrimary} />
                ) : (
                  <Text style={styles.primaryText}>Criar</Text>
                )}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  header: { paddingHorizontal: 24, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: c.divider },
  title: { color: c.onSurface, fontSize: 28, fontWeight: "700" },
  sub: { color: c.muted, fontSize: 14, marginTop: 4 },
  list: { paddingHorizontal: 24, paddingTop: 16 },
  card: {
    minHeight: 132,
    borderRadius: 20,
    padding: 16,
    backgroundColor: c.surfaceSecondary,
    borderWidth: 1,
    borderColor: c.border,
    justifyContent: "space-between",
  },
  cardName: { color: c.onSurface, fontSize: 16, fontWeight: "600", marginTop: 12 },
  cardCount: { color: c.muted, fontSize: 12, marginTop: 4 },
  empty: { alignItems: "center", gap: 12, marginTop: 80 },
  emptyText: { color: c.onSurfaceTertiary, fontSize: 15 },
  fab: {
    position: "absolute",
    right: 24,
    height: 52,
    paddingHorizontal: 20,
    borderRadius: 999,
    backgroundColor: c.brandPrimary,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  fabText: { color: c.onBrandPrimary, fontWeight: "700", fontSize: 15 },
  modalWrap: { flex: 1, justifyContent: "center", padding: 24 },
  backdrop: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.6)" },
  dialog: { backgroundColor: c.surfaceSecondary, borderRadius: 20, padding: 24, borderWidth: 1, borderColor: c.border },
  dialogTitle: { color: c.onSurface, fontSize: 20, fontWeight: "700", marginBottom: 16 },
  input: {
    height: 52,
    borderRadius: 12,
    paddingHorizontal: 16,
    backgroundColor: c.surfaceTertiary,
    color: c.onSurface,
    fontSize: 16,
  },
  dialogActions: { flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 16 },
  ghostBtn: { height: 44, paddingHorizontal: 16, justifyContent: "center" },
  ghostText: { color: c.onSurfaceTertiary, fontWeight: "600" },
  primaryBtn: {
    height: 44,
    paddingHorizontal: 24,
    borderRadius: 999,
    backgroundColor: c.brandPrimary,
    justifyContent: "center",
  },
  primaryText: { color: c.onBrandPrimary, fontWeight: "700" },
}));
