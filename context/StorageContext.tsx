import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useThemeContext } from "@/context/ThemeContext";
import {
  DEFAULT_SETTINGS,
  addPaymentToList,
  calculateMonthlyData,
  calculatePeopleStats,
  calculateSummary,
  completeOnboardingState,
  createRecordObj,
  deletePaymentFromList,
  filterAndSortRecords,
  markSettledInList,
  resolveOnboardingState,
  round2,
  sanitizeRestoredRecords,
  sanitizeRestoredSettings,
  settleAllForInList,
  updateRecordInList,
} from "@/lib/ledger";
import { syncDueReminders } from "@/lib/notifications";
import type { AppSettings, FilterType, MonthlyData, PersonStats, Record, SortType, Summary } from "@/types";

export { round2 };

const RECORDS_KEY = "lendlog_records";
const SETTINGS_KEY = "lendlog_settings";
const ONBOARDING_KEY = "lendlog_onboarding_completed";

interface StorageContextType {
  records: Record[];
  settings: AppSettings;
  loading: boolean;
  createRecord: (name: string, amount: number, type: "lent" | "borrowed", note: string, date: string, dueDate: string) => Promise<void>;
  updateRecord: (id: string, data: Partial<Record>) => Promise<void>;
  deleteRecord: (id: string) => Promise<void>;
  markSettled: (id: string) => Promise<void>;
  settleAllFor: (name: string) => Promise<void>;
  deleteAllFor: (name: string) => Promise<void>;
  renamePerson: (oldName: string, newName: string) => Promise<void>;
  addPayment: (recordId: string, amount: number, note: string, date: string) => Promise<void>;
  deletePayment: (recordId: string, paymentId: string) => Promise<void>;
  getFilteredRecords: (filter: FilterType, search: string, sort: SortType, person?: string) => Record[];
  getPeople: () => PersonStats[];
  getSummary: () => Summary;
  getMonthlyData: () => MonthlyData[];
  saveSettings: (s: Partial<AppSettings>) => Promise<void>;
  clearAllRecords: () => Promise<void>;
  restoreData: (records: Record[], settings: Partial<AppSettings>) => Promise<void>;
  refresh: () => Promise<void>;
  hasCompletedOnboarding: boolean;
  completeOnboarding: (prefs?: { profileName?: string; currency?: string; theme?: "system" | "dark" | "light" }) => Promise<void>;
  resetOnboarding: () => Promise<void>;
}

const StorageContext = createContext<StorageContextType | null>(null);

export function StorageProvider({ children }: { children: React.ReactNode }) {
  const { themePreference, setThemePreference } = useThemeContext();
  const [records, setRecords] = useState<Record[]>([]);
  const [settings, setSettings] = useState<AppSettings>({ ...DEFAULT_SETTINGS });
  const [hasCompletedOnboarding, setHasCompletedOnboarding] = useState(true);
  const [loading, setLoading] = useState(true);

  const recordsRef = useRef<Record[]>([]);
  const settingsRef = useRef<AppSettings>({ ...DEFAULT_SETTINGS });
  const writeQueueRef = useRef<Promise<void>>(Promise.resolve());

  const enqueueWrite = useCallback(<T,>(fn: () => Promise<T>): Promise<T> => {
    const next = writeQueueRef.current.then(fn, fn);
    writeQueueRef.current = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }, []);

  const loadData = useCallback(async () => {
    try {
      const [rRaw, sRaw, oRaw] = await Promise.all([
        AsyncStorage.getItem(RECORDS_KEY),
        AsyncStorage.getItem(SETTINGS_KEY),
        AsyncStorage.getItem(ONBOARDING_KEY),
      ]);
      const resolved = resolveOnboardingState({ oRaw, rRaw, sRaw });
      recordsRef.current = resolved.loadedRecords;
      settingsRef.current = resolved.loadedSettings;
      setRecords(resolved.loadedRecords);
      setSettings(resolved.loadedSettings);
      setHasCompletedOnboarding(resolved.hasCompletedOnboarding);
      if (resolved.shouldPersistFlag) {
        await AsyncStorage.setItem(ONBOARDING_KEY, "true");
      }
    } catch {
      // fallback to defaults
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Keep settings.theme in sync with ThemeContext when user toggles theme
  useEffect(() => {
    if (!loading && settingsRef.current.theme !== themePreference) {
      const updated = { ...settingsRef.current, theme: themePreference };
      settingsRef.current = updated;
      setSettings(updated);
      AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(updated)).catch(() => {});
    }
  }, [themePreference, loading]);

  // Sync local due-date notification reminders whenever records or currency change
  useEffect(() => {
    if (!loading) {
      syncDueReminders(records, settings.currency).catch(() => {});
    }
  }, [records, settings.currency, loading]);

  const mutateRecords = useCallback(
    (updater: (current: Record[]) => Record[]) =>
      enqueueWrite(async () => {
        const next = updater(recordsRef.current);
        await AsyncStorage.setItem(RECORDS_KEY, JSON.stringify(next));
        recordsRef.current = next;
        setRecords(next);
      }),
    [enqueueWrite],
  );

  const createRecord = (
    name: string,
    amount: number,
    type: "lent" | "borrowed",
    note: string,
    date: string,
    dueDate: string,
  ) =>
    mutateRecords((curr) => [createRecordObj(name, amount, type, note, date, dueDate), ...curr]);

  const updateRecord = (id: string, data: Partial<Record>) =>
    mutateRecords((curr) => updateRecordInList(curr, id, data));

  const deleteRecord = (id: string) =>
    mutateRecords((curr) => curr.filter((r) => r.id !== id));

  const markSettled = (id: string) =>
    mutateRecords((curr) => markSettledInList(curr, id));

  const settleAllFor = (name: string) =>
    mutateRecords((curr) => settleAllForInList(curr, name));

  const deleteAllFor = (name: string) =>
    mutateRecords((curr) => curr.filter((r) => r.name.toLowerCase() !== name.toLowerCase()));

  const renamePerson = (oldName: string, newName: string) => {
    const trimmed = newName.trim();
    if (!trimmed) return Promise.resolve();
    const now = new Date().toISOString();
    const target = oldName.toLowerCase();
    return mutateRecords((curr) =>
      curr.map((r) => (r.name.toLowerCase() === target ? { ...r, name: trimmed, updated: now } : r)),
    );
  };

  const addPayment = (recordId: string, amount: number, note: string, date: string) =>
    mutateRecords((curr) => addPaymentToList(curr, recordId, amount, note, date));

  const deletePayment = (recordId: string, paymentId: string) =>
    mutateRecords((curr) => deletePaymentFromList(curr, recordId, paymentId));

  const getFilteredRecords = useCallback(
    (filter: FilterType, search: string, sort: SortType, person?: string): Record[] =>
      filterAndSortRecords(records, filter, search, sort, person),
    [records],
  );

  const people = useMemo(() => calculatePeopleStats(records), [records]);
  const summary = useMemo(() => calculateSummary(records), [records]);
  const monthlyData = useMemo(() => calculateMonthlyData(records), [records]);

  const getPeople = useCallback(() => people, [people]);
  const getSummary = useCallback(() => summary, [summary]);
  const getMonthlyData = useCallback(() => monthlyData, [monthlyData]);

  const saveSettings = useCallback(
    (s: Partial<AppSettings>) =>
      enqueueWrite(async () => {
        const updated = { ...settingsRef.current, ...s };
        await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(updated));
        settingsRef.current = updated;
        setSettings(updated);
      }),
    [enqueueWrite],
  );

  const clearAllRecords = () => mutateRecords(() => []);

  const restoreData = async (newRecords: Record[], newSettings: Partial<AppSettings>) => {
    if (!Array.isArray(newRecords)) return;
    const sanitized = sanitizeRestoredRecords(newRecords);
    const safeSettings = sanitizeRestoredSettings(newSettings);
    await enqueueWrite(async () => {
      const updatedSettings = { ...settingsRef.current, ...safeSettings };
      await Promise.all([
        AsyncStorage.setItem(RECORDS_KEY, JSON.stringify(sanitized)),
        AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(updatedSettings)),
        AsyncStorage.setItem(ONBOARDING_KEY, "true"),
      ]);
      recordsRef.current = sanitized;
      settingsRef.current = updatedSettings;
      setRecords(sanitized);
      setSettings(updatedSettings);
      setHasCompletedOnboarding(true);
    });
    if (safeSettings.theme) {
      await setThemePreference(safeSettings.theme);
    }
  };

  const completeOnboarding = async (prefs?: {
    profileName?: string;
    currency?: string;
    theme?: "system" | "dark" | "light";
  }) => {
    const { updatedSettings, onboardingFlag } = completeOnboardingState(settingsRef.current, prefs);
    await enqueueWrite(async () => {
      await Promise.all([
        AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(updatedSettings)),
        AsyncStorage.setItem(ONBOARDING_KEY, onboardingFlag),
      ]);
      settingsRef.current = updatedSettings;
      setSettings(updatedSettings);
      setHasCompletedOnboarding(true);
    });
    if (prefs?.theme) {
      await setThemePreference(prefs.theme);
    }
  };

  const resetOnboarding = async () => {
    await AsyncStorage.setItem(ONBOARDING_KEY, "false");
    setHasCompletedOnboarding(false);
  };

  const refresh = loadData;

  return (
    <StorageContext.Provider
      value={{
        records,
        settings,
        loading,
        hasCompletedOnboarding,
        completeOnboarding,
        resetOnboarding,
        createRecord,
        updateRecord,
        deleteRecord,
        markSettled,
        settleAllFor,
        deleteAllFor,
        renamePerson,
        addPayment,
        deletePayment,
        getFilteredRecords,
        getPeople,
        getSummary,
        getMonthlyData,
        saveSettings,
        clearAllRecords,
        restoreData,
        refresh,
      }}
    >
      {children}
    </StorageContext.Provider>
  );
}

export function useStorage() {
  const ctx = useContext(StorageContext);
  if (!ctx) throw new Error("useStorage must be used within StorageProvider");
  return ctx;
}
