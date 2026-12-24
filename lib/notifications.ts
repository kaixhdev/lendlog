import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { planDueReminderSync } from "@/lib/ledger";
import type { Record } from "@/types";

const SAME_DAY_REMINDED_KEY = "lendlog_same_day_reminded";
let handlerConfigured = false;
let syncQueue: Promise<void> = Promise.resolve();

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

async function runSyncDueReminders(records: Record[], currency: string): Promise<void> {
  if (Platform.OS === "web") return;
  ensureHandler();

  let sameDayReminded: string[] = [];
  try {
    const raw = await AsyncStorage.getItem(SAME_DAY_REMINDED_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) sameDayReminded = parsed.filter((x) => typeof x === "string");
    }
  } catch {
    sameDayReminded = [];
  }

  const scheduled = await Notifications.getAllScheduledNotificationsAsync().catch(() => []);
  const plan = planDueReminderSync(
    records,
    currency,
    scheduled.map((n) => n.identifier),
    sameDayReminded,
  );

  await Promise.all(
    plan.toCancel.map((id) => Notifications.cancelScheduledNotificationAsync(id).catch(() => {})),
  );

  const nextReminded = new Set(plan.nextReminded);
  if (plan.toSchedule.length === 0) {
    await AsyncStorage.setItem(SAME_DAY_REMINDED_KEY, JSON.stringify(plan.nextReminded)).catch(() => {});
    return;
  }

  const perm = await Notifications.getPermissionsAsync().catch(() => ({ status: "undetermined" }));
  if (perm.status !== "granted") {
    await AsyncStorage.setItem(SAME_DAY_REMINDED_KEY, JSON.stringify(plan.nextReminded)).catch(() => {});
    return;
  }
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("due-reminders", {
      name: "Due Date Reminders",
      importance: Notifications.AndroidImportance.HIGH,
    }).catch(() => {});
  }

  await Promise.all(
    plan.toSchedule.map(async ({ spec, key }) => {
      await Notifications.scheduleNotificationAsync({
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
      }).catch(() => {});
      if (spec.isAfter9amSameDay) {
        nextReminded.add(key);
      }
    }),
  );

  await AsyncStorage.setItem(SAME_DAY_REMINDED_KEY, JSON.stringify(Array.from(nextReminded))).catch(() => {});
}

/** Serialized sync of due-date reminders so rapid edits cannot interleave cancel/schedule. */
export function syncDueReminders(records: Record[], currency: string): Promise<void> {
  const next = syncQueue.then(
    () => runSyncDueReminders(records, currency),
    () => runSyncDueReminders(records, currency),
  );
  syncQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}
