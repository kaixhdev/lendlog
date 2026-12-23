import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { buildDueReminderSpec } from "@/lib/ledger";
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
  const remindedSet = new Set(sameDayReminded);

  const specs = records
    .map((r) => {
      const spec = buildDueReminderSpec(r, currency);
      if (!spec) return null;
      const key = `${r.id}:${r.due_date}`;
      // Never re-schedule the +60s fallback repeatedly on every edit the same day
      if (spec.isAfter9amSameDay && remindedSet.has(key)) {
        return null;
      }
      return { spec, key };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((n) => n.identifier.startsWith("due_"))
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier).catch(() => {})),
  );

  if (specs.length === 0) return;

  const granted = await requestNotificationPermission();
  if (!granted) return;

  const nextReminded = new Set<string>();
  const activeKeys = new Set(records.filter((r) => !r.settled && r.due_date).map((r) => `${r.id}:${r.due_date}`));
  for (const k of remindedSet) {
    if (activeKeys.has(k)) nextReminded.add(k);
  }

  await Promise.all(
    specs.map(async ({ spec, key }) => {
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
