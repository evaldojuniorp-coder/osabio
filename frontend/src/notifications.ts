import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

import { api, Quote, User } from "@/src/api";

if (Platform.OS !== "web") {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

export const notificationsSupported = Platform.OS !== "web";

export async function getPermission() {
  return Notifications.getPermissionsAsync();
}

export async function requestPermission() {
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("daily", {
      name: "Frase do dia",
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  return Notifications.requestPermissionsAsync();
}

export async function cancelDaily() {
  if (!notificationsSupported) return;
  await Notifications.cancelAllScheduledNotificationsAsync();
}

// Schedules one personalized quote per day for the next 7 days at the user's chosen time.
export async function scheduleDaily(user: User) {
  if (!notificationsSupported) return;
  await cancelDaily();
  if (!user.notify_enabled) return;
  const perm = await Notifications.getPermissionsAsync();
  if (!perm.granted) return;
  const quotes = await api<Quote[]>("/quotes/upcoming?count=7");
  const [h, m] = user.notify_time.split(":").map(Number);
  const now = new Date();
  for (let i = 0; i < quotes.length; i++) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, h, m, 0);
    if (date <= now) date.setDate(date.getDate() + 7);
    const q = quotes[i];
    await Notifications.scheduleNotificationAsync({
      content: {
        title: "Sua frase do dia",
        body: `“${q.text}” — ${q.author}`,
        data: { quoteId: q.id },
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: "daily" },
    });
  }
}
