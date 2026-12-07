import Feather from "@react-native-vector-icons/feather";
import { Linking, Pressable, Text, View } from "react-native";

import { makeStyles, useTheme } from "@/src/theme";

// MOCK in-house ad placement. Swap for AdMob banner once a native build exists.
const ADS = [
  { title: "Clube do Livro Sábio", body: "Uma leitura clássica por mês, com resumos e debates.", cta: "Conhecer" },
  { title: "Diário da Gratidão", body: "Anote três boas coisas do seu dia. Simples assim.", cta: "Saiba mais" },
];

export function AdBanner({ variant = 0, testID = "ad-banner" }: { variant?: number; testID?: string }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const ad = ADS[variant % ADS.length];
  return (
    <Pressable
      testID={testID}
      style={({ pressed }) => [styles.wrap, pressed && { opacity: 0.8 }]}
      onPress={() => Linking.openURL("https://emergent.sh")}
    >
      <View style={styles.icon}>
        <Feather name="book-open" size={18} color={colors.onBrandTertiary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.label}>Patrocinado</Text>
        <Text style={styles.title} numberOfLines={1}>{ad.title}</Text>
        <Text style={styles.body} numberOfLines={2}>{ad.body}</Text>
      </View>
      <Text style={styles.cta}>{ad.cta}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((c) => ({
  wrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.surfaceSecondary,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 6,
    backgroundColor: c.brandTertiary,
    alignItems: "center",
    justifyContent: "center",
  },
  label: { color: c.muted, fontSize: 10, letterSpacing: 1, textTransform: "uppercase" },
  title: { color: c.onSurface, fontSize: 14, fontWeight: "600", marginTop: 2 },
  body: { color: c.onSurfaceTertiary, fontSize: 12, marginTop: 2 },
  cta: { color: c.brand, fontSize: 12, fontWeight: "600" },
}));
