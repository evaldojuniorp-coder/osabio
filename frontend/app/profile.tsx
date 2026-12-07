import Feather from "@react-native-vector-icons/feather";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Linking, Pressable, ScrollView, Switch, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api, CATEGORIES, User } from "@/src/api";
import { useAuth } from "@/src/auth";
import { AdBanner } from "@/src/components/AdBanner";
import {
  cancelDaily,
  getPermission,
  notificationsSupported,
  requestPermission,
  scheduleDaily,
} from "@/src/notifications";
import { useQuoteActions } from "@/src/quote-actions";
import { makeStyles, useTheme } from "@/src/theme";

const TIMES = ["06:00", "07:00", "08:00", "09:00", "12:00", "18:00", "20:00", "21:00", "22:00"];

export default function Profile() {
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const qc = useQueryClient();
  const { user, setUser, logout } = useAuth();
  const { toast } = useQuoteActions();
  const [saving, setSaving] = useState(false);
  const [blocked, setBlocked] = useState(false);

  if (!user) return null;

  const update = async (patch: Partial<User>) => {
    setSaving(true);
    try {
      const u = await api<User>("/me/preferences", { method: "PUT", body: patch });
      setUser(u);
      qc.invalidateQueries({ queryKey: ["daily"] });
      if (u.notify_enabled) await scheduleDaily(u);
      else await cancelDaily();
      return u;
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const toggleNotify = async (on: boolean) => {
    if (!on) {
      await update({ notify_enabled: false });
      return;
    }
    if (notificationsSupported) {
      let perm = await getPermission();
      if (!perm.granted && perm.canAskAgain) perm = await requestPermission();
      if (!perm.granted) {
        setBlocked(!perm.canAskAgain);
        toast("Permita notificações para receber sua frase diária.");
        return;
      }
      setBlocked(false);
    }
    await update({ notify_enabled: true });
    toast(
      notificationsSupported
        ? `Pronto! Frase diária às ${user.notify_time}.`
        : "Preferência salva. Notificações funcionam no app iPhone/Android.",
    );
  };

  const toggleTopic = (id: string) => {
    const topics = user.topics.includes(id) ? user.topics.filter((t) => t !== id) : [...user.topics, id];
    update({ topics });
  };

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: insets.top + 4 }]}>
        <Pressable testID="profile-back-button" onPress={() => router.back()} style={styles.iconBtn}>
          <Feather name="arrow-left" size={22} color={colors.onSurface} />
        </Pressable>
        <Text style={styles.headerTitle}>Perfil</Text>
        <View style={styles.iconBtn}>{saving && <ActivityIndicator color={colors.brand} />}</View>
      </View>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
        <Text style={styles.name} testID="profile-name">{user.name}</Text>
        <Text style={styles.email} testID="profile-email">{user.email}</Text>

        <Text style={styles.section}>Notificação diária</Text>
        <View style={styles.card}>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>Frase do dia</Text>
              <Text style={styles.rowSub}>Uma frase motivadora ou reflexiva, escolhida pelos seus temas.</Text>
            </View>
            <Switch
              testID="notify-toggle"
              value={user.notify_enabled}
              onValueChange={toggleNotify}
              trackColor={{ true: colors.brandSecondary, false: colors.surfaceTertiary }}
              thumbColor={user.notify_enabled ? colors.brand : colors.muted}
            />
          </View>
          {blocked && (
            <Pressable testID="open-settings-button" onPress={() => Linking.openSettings()} style={styles.settingsBtn}>
              <Feather name="settings" size={16} color={colors.brand} />
              <Text style={styles.settingsText}>Abrir Ajustes para permitir notificações</Text>
            </Pressable>
          )}
          <Text style={styles.rowSub}>Horário</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRowContent} style={styles.chipRow}>
            {TIMES.map((t) => (
              <Pressable
                key={t}
                testID={`notify-time-${t}`}
                onPress={() => update({ notify_time: t })}
                style={[styles.chip, user.notify_time === t && styles.chipActive]}
              >
                <Text style={[styles.chipText, user.notify_time === t && styles.chipTextActive]}>{t}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        <Text style={styles.section}>Seus temas</Text>
        <Text style={styles.rowSub}>Personalizam a frase do dia, as notificações e o feed.</Text>
        <View style={styles.topics}>
          {CATEGORIES.map((c) => {
            const on = user.topics.includes(c.id);
            return (
              <Pressable
                key={c.id}
                testID={`topic-${c.id}`}
                onPress={() => toggleTopic(c.id)}
                style={[styles.chip, on && styles.chipActive]}
              >
                <Text style={[styles.chipText, on && styles.chipTextActive]}>{c.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <Pressable testID="logout-button" onPress={logout} style={styles.logout}>
          <Feather name="log-out" size={18} color={colors.onError} />
          <Text style={styles.logoutText}>Sair da conta</Text>
        </Pressable>

        <View style={styles.divider} />
        <AdBanner testID="profile-ad-banner" />
      </ScrollView>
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
  headerTitle: { flex: 1, textAlign: "center", color: c.onSurface, fontSize: 18, fontWeight: "700" },
  content: { paddingHorizontal: 24, paddingTop: 24 },
  name: { color: c.onSurface, fontSize: 24, fontWeight: "700" },
  email: { color: c.muted, fontSize: 14, marginTop: 4 },
  section: { color: c.onSurface, fontSize: 18, fontWeight: "700", marginTop: 32, marginBottom: 8 },
  card: { backgroundColor: c.surfaceSecondary, borderRadius: 20, padding: 16, borderWidth: 1, borderColor: c.border, gap: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  rowTitle: { color: c.onSurface, fontSize: 16, fontWeight: "600" },
  rowSub: { color: c.muted, fontSize: 13, lineHeight: 18 },
  settingsBtn: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 },
  settingsText: { color: c.brand, fontWeight: "600", fontSize: 14 },
  chipRow: { height: 56, flexGrow: 0, marginHorizontal: -16 },
  chipRowContent: { gap: 8, paddingHorizontal: 16, alignItems: "center" },
  chip: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.surfaceTertiary,
    justifyContent: "center",
    flexShrink: 0,
  },
  chipActive: { borderColor: c.brand, backgroundColor: c.brandTertiary },
  chipText: { color: c.onSurfaceTertiary, fontSize: 13 },
  chipTextActive: { color: c.onBrandTertiary },
  topics: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  logout: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 52,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: c.error,
    marginTop: 32,
  },
  logoutText: { color: c.onError, fontWeight: "700", fontSize: 15 },
  divider: { height: 1, backgroundColor: c.divider, marginVertical: 24 },
}));
