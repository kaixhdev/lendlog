import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { buildDueReminderSpec } from "@/lib/ledger";
import type { Record } from "@/types";

let handlerConfigured = false;

function ensureHandler() {
  if (handlerConfigured || Platform.OS === "web") return;
  handlerConfigured = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

/** Request notification permission (used during first-time setup or when scheduling reminders). */
export async function requestNotificationPermission(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  ensureHandler();
  try {
    const existing = await Notifications.getPermissionsAsync();
    let status = existing.status;
    if (status !== "granted") {
      const req = await Notifications.requestPermissionsAsync();
      status = req.status;
    }
    if (status !== "granted") return false;
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("due-reminders", {
        name: "Due Date Reminders",
        importance: Notifications.AndroidImportance.HIGH,
      });
    }
    return true;
  } catch {
    return false;
  }
}

/** Cancel stale due-date reminders and schedule notifications for active due records. */
export async function syncDueReminders(records: Record[], currency: string): Promise<void> {
  if (Platform.OS === "web") return;
  ensureHandler();

  const specs = records
    .map((r) => buildDueReminderSpec(r, currency))
    .filter((s): s is NonNullable<typeof s> => s !== null);

  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((n) => n.identifier.startsWith("due_"))
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier).catch(() => {})),
  );

  if (specs.length === 0) return;

  const granted = await requestNotificationPermission();
  if (!granted) return;

  await Promise.all(
    specs.map((spec) =>
      Notifications.scheduleNotificationAsync({
        identifier: spec.identifier,
        content: {
          title: spec.title,
          body: spec.body,
          sound: true,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: spec.triggerDate,
          ...(Platform.OS === "android" ? { channelId: "due-reminders" } : {}),
        },
      }).catch(() => {}),
    ),
  );
}
