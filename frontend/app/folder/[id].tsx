import Feather from "@react-native-vector-icons/feather";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, FlatList, Modal, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api, Folder, Quote } from "@/src/api";
import { QuoteCard } from "@/src/components/QuoteCard";
import { useQuoteActions } from "@/src/quote-actions";
import { makeStyles, useTheme } from "@/src/theme";

type FolderDetail = Folder & { quotes: Quote[] };

export default function FolderScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const qc = useQueryClient();
  const { toast } = useQuoteActions();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [confirm, setConfirm] = useState(false);

  const folder = useQuery({ queryKey: ["folder", id], queryFn: () => api<FolderDetail>(`/folders/${id}`) });
  const remove = useMutation({
    mutationFn: (qid: string) => api(`/folders/${id}/quotes/${qid}`, { method: "DELETE" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["folder", id] });
      qc.invalidateQueries({ queryKey: ["folders"] });
      toast("Frase removida da coleção");
    },
  });
  const del = useMutation({
    mutationFn: () => api(`/folders/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["folders"] });
      setConfirm(false);
      toast("Coleção excluída");
      router.back();
    },
  });

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: insets.top + 4 }]}>
        <Pressable testID="folder-back-button" onPress={() => router.back()} style={styles.iconBtn}>
          <Feather name="arrow-left" size={22} color={colors.onSurface} />
        </Pressable>
        <Text style={styles.title} numberOfLines={1} testID="folder-title">{folder.data?.name ?? ""}</Text>
        <Pressable testID="folder-delete-button" onPress={() => setConfirm(true)} style={styles.iconBtn}>
          <Feather name="trash-2" size={20} color={colors.onError} />
        </Pressable>
      </View>
      <FlatList
        data={folder.data?.quotes ?? []}
        keyExtractor={(q) => q.id}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 24 }]}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        renderItem={({ item, index }) => (
          <QuoteCard quote={item} index={index} onRemove={() => remove.mutate(item.id)} />
        )}
        ListEmptyComponent={
          folder.isLoading ? (
            <ActivityIndicator color={colors.brand} style={{ marginTop: 48 }} />
          ) : (
            <View style={styles.empty} testID="folder-empty">
              <Feather name="bookmark" size={40} color={colors.muted} />
              <Text style={styles.emptyText}>Esta coleção está vazia.{"\n"}Toque no marcador de uma frase para salvá-la aqui.</Text>
            </View>
          )
        }
      />
      <Modal visible={confirm} transparent animationType="fade" onRequestClose={() => setConfirm(false)} statusBarTranslucent>
        <View style={styles.modalWrap}>
          <Pressable style={styles.backdrop} onPress={() => setConfirm(false)} />
          <View style={styles.dialog} testID="folder-delete-dialog">
            <Text style={styles.dialogTitle}>Excluir coleção?</Text>
            <Text style={styles.dialogBody}>As frases continuam disponíveis no app; apenas a pasta será removida.</Text>
            <View style={styles.actions}>
              <Pressable testID="folder-delete-cancel" onPress={() => setConfirm(false)} style={styles.ghost}>
                <Text style={styles.ghostText}>Cancelar</Text>
              </Pressable>
              <Pressable testID="folder-delete-confirm" onPress={() => del.mutate()} style={styles.danger}>
                <Text style={styles.dangerText}>Excluir</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: c.divider,
  },
  iconBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  title: { flex: 1, color: c.onSurface, fontSize: 20, fontWeight: "700", textAlign: "center" },
  list: { paddingHorizontal: 24, paddingTop: 16 },
  empty: { alignItems: "center", gap: 12, marginTop: 80 },
  emptyText: { color: c.onSurfaceTertiary, fontSize: 15, textAlign: "center", lineHeight: 22 },
  modalWrap: { flex: 1, justifyContent: "center", padding: 24 },
  backdrop: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.6)" },
  dialog: { backgroundColor: c.surfaceSecondary, borderRadius: 20, padding: 24, borderWidth: 1, borderColor: c.border },
  dialogTitle: { color: c.onSurface, fontSize: 20, fontWeight: "700" },
  dialogBody: { color: c.onSurfaceTertiary, fontSize: 14, marginTop: 8, lineHeight: 20 },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 24 },
  ghost: { height: 44, paddingHorizontal: 16, justifyContent: "center" },
  ghostText: { color: c.onSurfaceTertiary, fontWeight: "600" },
  danger: { height: 44, paddingHorizontal: 20, borderRadius: 999, backgroundColor: c.error, justifyContent: "center" },
  dangerText: { color: c.onError, fontWeight: "700" },
}));
