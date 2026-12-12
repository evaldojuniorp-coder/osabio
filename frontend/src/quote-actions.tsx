import Feather from "@react-native-vector-icons/feather";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import * as Sharing from "expo-sharing";
import { createContext, ReactNode, useCallback, useContext, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import Animated, { FadeInUp, FadeOutUp } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { captureRef } from "react-native-view-shot";

import { api, Folder, Quote } from "@/src/api";
import { makeStyles, useTheme } from "@/src/theme";

export const HERO_IMAGE =
  "https://images.unsplash.com/photo-1608499500238-1536c6dd482f?crop=entropy&cs=srgb&fm=jpg&q=85&w=1200";

type Ctx = { share: (q: Quote) => void; save: (q: Quote) => void; toast: (msg: string) => void };
const QuoteActionsContext = createContext<Ctx | null>(null);

export function useQuoteActions() {
  const ctx = useContext(QuoteActionsContext);
  if (!ctx) throw new Error("useQuoteActions outside provider");
  return ctx;
}

export function QuoteActionsProvider({ children }: { children: ReactNode }) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const [shareQ, setShareQ] = useState<Quote | null>(null);
  const [saveQ, setSaveQ] = useState<Quote | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const toast = useCallback((m: string) => {
    setMsg(m);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setMsg(null), 2600);
  }, []);

  return (
    <QuoteActionsContext.Provider value={{ share: setShareQ, save: setSaveQ, toast }}>
      {children}
      {shareQ && <ShareSheet quote={shareQ} onClose={() => setShareQ(null)} toast={toast} />}
      {saveQ && <SaveSheet quote={saveQ} onClose={() => setSaveQ(null)} toast={toast} />}
      {msg && (
        <Animated.View
          entering={FadeInUp}
          exiting={FadeOutUp}
          style={[styles.toast, { top: insets.top + 8 }]}
          pointerEvents="none"
          testID="toast-message"
        >
          <Text style={styles.toastText}>{msg}</Text>
        </Animated.View>
      )}
    </QuoteActionsContext.Provider>
  );
}

type Bg = "escuro" | "dourado" | "foto";
type Format = "story" | "post";

function ShareSheet({ quote, onClose, toast }: { quote: Quote; onClose: () => void; toast: (m: string) => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const [bg, setBg] = useState<Bg>("foto");
  const [format, setFormat] = useState<Format>("story");
  const [busy, setBusy] = useState(false);
  const canvas = useRef<any>(null);

  const ratio = format === "story" ? 16 / 9 : 1;
  const maxH = H - insets.top - insets.bottom - 260;
  const w = Math.min(W - 48, maxH / ratio);
  const h = w * ratio;
  const len = quote.text.length;
  const fs = w * (len > 160 ? 0.052 : len > 90 ? 0.062 : 0.078);

  const doShare = async () => {
    if (Platform.OS === "web") {
      toast("Compartilhar imagem está disponível no app para iPhone e Android.");
      return;
    }
    setBusy(true);
    try {
      const uri = await captureRef(canvas, {
        format: "png",
        quality: 1,
        width: 1080,
        height: format === "story" ? 1920 : 1080,
      });
      if (!(await Sharing.isAvailableAsync())) throw new Error();
      await Sharing.shareAsync(uri, { mimeType: "image/png", dialogTitle: "Compartilhar frase", UTI: "public.png" });
    } catch {
      toast("Não foi possível gerar a imagem. Tente novamente.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible animationType="slide" transparent={false} onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.sheetFull, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 }]} testID="share-sheet">
        <View style={styles.sheetHeader}>
          <Text style={styles.sheetTitle}>Compartilhar</Text>
          <Pressable testID="share-close-button" onPress={onClose} hitSlop={10} style={styles.iconBtn}>
            <Feather name="x" size={22} color={colors.onSurface} />
          </Pressable>
        </View>
        <View style={styles.canvasWrap}>
          <View ref={canvas} collapsable={false} style={[styles.canvas, { width: w, height: h }]} testID="share-canvas">
            {bg === "foto" && <Image source={{ uri: HERO_IMAGE }} style={StyleSheetFill} contentFit="cover" />}
            <LinearGradient
              colors={
                bg === "dourado"
                  ? [colors.brandTertiary, colors.surface]
                  : bg === "foto"
                    ? ["rgba(13,13,13,0.45)", "rgba(13,13,13,0.92)"]
                    : [colors.surfaceSecondary, colors.surface]
              }
              style={StyleSheetFill}
            />
            <View style={{ flex: 1, padding: w * 0.09, justifyContent: "center" }}>
              <Text style={[styles.canvasMark, { fontSize: w * 0.2, lineHeight: w * 0.2, height: w * 0.12 }]}>“</Text>
              <Text style={[styles.canvasText, { fontSize: fs, lineHeight: fs * 1.4 }]}>{quote.text}</Text>
              <View style={[styles.canvasLine, { marginVertical: w * 0.05 }]} />
              <Text style={[styles.canvasAuthor, { fontSize: w * 0.042 }]}>{quote.author}</Text>
              {quote.source ? (
                <Text style={[styles.canvasSource, { fontSize: w * 0.034 }]}>{quote.source}</Text>
              ) : null}
            </View>
            <Text style={[styles.canvasBrand, { fontSize: w * 0.035, bottom: w * 0.055, opacity: 0.85 }]}>SÁBIO · Baixe grátis na Google Play</Text>
          </View>
        </View>
        <View style={styles.optRow}>
          {(["story", "post"] as Format[]).map((f) => (
            <Pressable
              key={f}
              testID={`share-format-${f}`}
              onPress={() => setFormat(f)}
              style={[styles.chip, format === f && styles.chipActive]}
            >
              <Text style={[styles.chipText, format === f && styles.chipTextActive]}>
                {f === "story" ? "Stories / Status 9:16" : "Post 1:1"}
              </Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.optRow}>
          {(["foto", "escuro", "dourado"] as Bg[]).map((b) => (
            <Pressable
              key={b}
              testID={`share-bg-${b}`}
              onPress={() => setBg(b)}
              style={[styles.chip, bg === b && styles.chipActive]}
            >
              <Text style={[styles.chipText, bg === b && styles.chipTextActive]}>
                {b === "foto" ? "Foto" : b === "escuro" ? "Escuro" : "Dourado"}
              </Text>
            </Pressable>
          ))}
        </View>
        <Pressable
          testID="share-confirm-button"
          onPress={doShare}
          disabled={busy}
          style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.85 }]}
        >
          {busy ? (
            <ActivityIndicator color={colors.onBrandPrimary} />
          ) : (
            <>
              <Feather name="share" size={18} color={colors.onBrandPrimary} />
              <Text style={styles.primaryText}>Compartilhar imagem</Text>
            </>
          )}
        </Pressable>
      </View>
    </Modal>
  );
}

const StyleSheetFill = { position: "absolute" as const, top: 0, left: 0, right: 0, bottom: 0 };

function SaveSheet({ quote, onClose, toast }: { quote: Quote; onClose: () => void; toast: (m: string) => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const folders = useQuery({ queryKey: ["folders"], queryFn: () => api<Folder[]>("/folders") });

  const toggle = useMutation({
    mutationFn: (f: Folder) =>
      f.quote_ids.includes(quote.id)
        ? api(`/folders/${f.id}/quotes/${quote.id}`, { method: "DELETE" })
        : api(`/folders/${f.id}/quotes`, { method: "POST", body: { quote_id: quote.id } }),
    onSuccess: (_d, f) => {
      qc.invalidateQueries({ queryKey: ["folders"] });
      qc.invalidateQueries({ queryKey: ["folder", f.id] });
      toast(f.quote_ids.includes(quote.id) ? `Removida de “${f.name}”` : `Salva em “${f.name}”`);
    },
    onError: (e: Error) => toast(e.message),
  });

  const create = useMutation({
    mutationFn: async () => {
      const f = await api<Folder>("/folders", { method: "POST", body: { name: name.trim() } });
      await api(`/folders/${f.id}/quotes`, { method: "POST", body: { quote_id: quote.id } });
      return f;
    },
    onSuccess: (f) => {
      setName("");
      qc.invalidateQueries({ queryKey: ["folders"] });
      toast(`Salva em “${f.name}”`);
    },
    onError: (e: Error) => toast(e.message),
  });

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} testID="save-sheet-backdrop" />
      <KeyboardAvoidingView behavior="padding" style={styles.bottomWrap} pointerEvents="box-none">
        <View style={[styles.bottomSheet, { paddingBottom: insets.bottom + 16 }]} testID="save-sheet">
          <View style={styles.grabber} />
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>Salvar em coleção</Text>
            <Pressable testID="save-close-button" onPress={onClose} hitSlop={10} style={styles.iconBtn}>
              <Feather name="x" size={22} color={colors.onSurface} />
            </Pressable>
          </View>
          <ScrollView style={{ maxHeight: 280 }} keyboardShouldPersistTaps="handled">
            {folders.isLoading && <ActivityIndicator color={colors.brand} style={{ margin: 16 }} />}
            {folders.data?.length === 0 && (
              <Text style={styles.emptyText}>Você ainda não tem coleções. Crie a primeira abaixo.</Text>
            )}
            {folders.data?.map((f) => {
              const inside = f.quote_ids.includes(quote.id);
              return (
                <Pressable
                  key={f.id}
                  testID={`save-folder-${f.id}`}
                  onPress={() => toggle.mutate(f)}
                  style={({ pressed }) => [styles.folderRow, pressed && { opacity: 0.7 }]}
                >
                  <Feather name="folder" size={18} color={colors.brand} />
                  <Text style={styles.folderName} numberOfLines={1}>{f.name}</Text>
                  <Text style={styles.folderCount}>{f.count}</Text>
                  <Feather
                    name={inside ? "check-circle" : "circle"}
                    size={20}
                    color={inside ? colors.brand : colors.muted}
                  />
                </Pressable>
              );
            })}
          </ScrollView>
          <View style={styles.newRow}>
            <TextInput
              testID="new-folder-input"
              value={name}
              onChangeText={setName}
              placeholder="Nova coleção (ex.: Para recomeçar)"
              placeholderTextColor={colors.muted}
              style={styles.input}
              maxLength={40}
              returnKeyType="done"
              onSubmitEditing={() => name.trim() && create.mutate()}
            />
            <Pressable
              testID="new-folder-create-button"
              disabled={!name.trim() || create.isPending}
              onPress={() => create.mutate()}
              style={[styles.addBtn, !name.trim() && { opacity: 0.4 }]}
            >
              {create.isPending ? (
                <ActivityIndicator color={colors.onBrandPrimary} />
              ) : (
                <Feather name="plus" size={20} color={colors.onBrandPrimary} />
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const useStyles = makeStyles((c) => ({
  toast: {
    position: "absolute",
    left: 16,
    right: 16,
    backgroundColor: c.surfaceTertiary,
    borderColor: c.borderStrong,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  toastText: { color: c.onSurface, fontSize: 14, textAlign: "center" },
  sheetFull: { flex: 1, backgroundColor: c.surface, paddingHorizontal: 24 },
  sheetHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  sheetTitle: { color: c.onSurface, fontSize: 20, fontWeight: "700" },
  iconBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  canvasWrap: { flex: 1, alignItems: "center", justifyContent: "center" },
  canvas: { borderRadius: 12, overflow: "hidden", backgroundColor: c.surface, borderWidth: 1, borderColor: c.border },
  canvasMark: { color: c.brand, fontFamily: "Georgia" },
  canvasText: { color: c.onSurface, fontFamily: "Georgia" },
  canvasLine: { width: 40, height: 2, backgroundColor: c.brand },
  canvasAuthor: { color: c.brand, fontWeight: "700" },
  canvasSource: { color: c.onSurfaceTertiary, fontStyle: "italic", marginTop: 4 },
  canvasBrand: { position: "absolute", left: 0, right: 0, textAlign: "center", color: c.muted, letterSpacing: 2 },
  optRow: { flexDirection: "row", gap: 8, marginTop: 12, justifyContent: "center" },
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
  primaryBtn: {
    marginTop: 16,
    height: 52,
    borderRadius: 999,
    backgroundColor: c.brandPrimary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  primaryText: { color: c.onBrandPrimary, fontSize: 16, fontWeight: "700" },
  backdrop: { ...StyleSheetFill, backgroundColor: "rgba(0,0,0,0.6)" },
  bottomWrap: { flex: 1, justifyContent: "flex-end" },
  bottomSheet: {
    backgroundColor: c.surfaceSecondary,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 8,
    borderWidth: 1,
    borderColor: c.border,
  },
  grabber: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: c.borderStrong, marginBottom: 8 },
  emptyText: { color: c.muted, fontSize: 14, paddingVertical: 16 },
  folderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 52,
    borderBottomWidth: 1,
    borderBottomColor: c.divider,
  },
  folderName: { flex: 1, color: c.onSurface, fontSize: 16 },
  folderCount: { color: c.muted, fontSize: 13 },
  newRow: { flexDirection: "row", gap: 8, marginTop: 16 },
  input: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    paddingHorizontal: 16,
    backgroundColor: c.surfaceTertiary,
    color: c.onSurface,
    fontSize: 15,
  },
  addBtn: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: c.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
  },
}));
