import Feather from "@react-native-vector-icons/feather";
import { useRouter } from "expo-router";
import { Pressable, Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

import { Quote, TYPE_LABEL } from "@/src/api";
import { useQuoteActions } from "@/src/quote-actions";
import { makeStyles, useTheme } from "@/src/theme";

type Props = { quote: Quote; index?: number; note?: string; onRemove?: () => void };

export function QuoteCard({ quote, index = 0, note, onRemove }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const router = useRouter();
  const { share, save } = useQuoteActions();
  return (
    <Animated.View entering={FadeInDown.delay(Math.min(index, 8) * 50).duration(350)}>
      <Pressable
        testID={`quote-card-${quote.id}`}
        style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
        onPress={() => router.push(`/quote/${quote.id}`)}
      >
        <View style={styles.badgeRow}>
          <Text style={styles.badge}>{TYPE_LABEL[quote.type]}</Text>
          {quote.ai && <Text style={styles.aiBadge}>IA</Text>}
        </View>
        <Text style={styles.text}>“{quote.text}”</Text>
        <Text style={styles.author} testID={`quote-author-${quote.id}`}>
          — {quote.author}
          {quote.source ? <Text style={styles.source}>, {quote.source}</Text> : null}
        </Text>
        {note ? <Text style={styles.note}>{note}</Text> : null}
        <View style={styles.actions}>
          {onRemove && (
            <Pressable testID={`quote-remove-${quote.id}`} hitSlop={8} style={styles.action} onPress={onRemove}>
              <Feather name="trash-2" size={18} color={colors.muted} />
            </Pressable>
          )}
          <Pressable testID={`quote-save-${quote.id}`} hitSlop={8} style={styles.action} onPress={() => save(quote)}>
            <Feather name="bookmark" size={18} color={colors.onSurfaceTertiary} />
          </Pressable>
          <Pressable testID={`quote-share-${quote.id}`} hitSlop={8} style={styles.action} onPress={() => share(quote)}>
            <Feather name="share-2" size={18} color={colors.brand} />
          </Pressable>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const useStyles = makeStyles((c) => ({
  card: {
    backgroundColor: c.surfaceSecondary,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: c.border,
    padding: 16,
  },
  badgeRow: { flexDirection: "row", gap: 8, marginBottom: 12 },
  badge: {
    color: c.onBrandTertiary,
    backgroundColor: c.brandTertiary,
    fontSize: 11,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    overflow: "hidden",
    letterSpacing: 0.5,
  },
  aiBadge: {
    color: c.onInfo,
    backgroundColor: c.info,
    fontSize: 11,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    overflow: "hidden",
  },
  text: { color: c.onSurface, fontSize: 17, lineHeight: 26, fontFamily: "Georgia" },
  author: { color: c.brand, fontSize: 13, marginTop: 12, fontWeight: "600" },
  source: { color: c.muted, fontStyle: "italic", fontWeight: "400" },
  note: { color: c.onSurfaceTertiary, fontSize: 13, marginTop: 8, lineHeight: 19 },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 4, marginTop: 8 },
  action: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
}));
