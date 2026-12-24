import type {
  AppSettings,
  FilterType,
  MonthlyData,
  Payment,
  PersonStats,
  Record,
  SortType,
  Summary,
} from "../types/index.ts";

export const DEFAULT_PROFILE_LOGO_URI = "asset://lendlog-logo";

export const DEFAULT_SETTINGS: AppSettings = {
  currency: "Rs.",
  theme: "dark",
  profileName: "Friend",
};

export function round2(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function genId(): string {
  return Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 11);
}

export function todayStr(offsetDays = 0): string {
  const d = new Date();
  if (offsetDays !== 0) d.setDate(d.getDate() + offsetDays);
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}

/** Parse DD/MM/YYYY (strictly rejecting calendar overflow like 31/02) or ISO date strings. */
export function parseRecordDate(dateStr: string): Date | null {
  if (!dateStr || typeof dateStr !== "string") return null;
  const trimmed = dateStr.trim();
  const ddmmyyyy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
  if (ddmmyyyy) {
    const d = Number(ddmmyyyy[1]);
    const m = Number(ddmmyyyy[2]) - 1;
    const y = Number(ddmmyyyy[3]);
    const date = new Date(y, m, d);
    if (date.getFullYear() === y && date.getMonth() === m && date.getDate() === d) {
      return date;
    }
    return null;
  }
  const yyyymmdd = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmed);
  if (yyyymmdd) {
    const y = Number(yyyymmdd[1]);
    const m = Number(yyyymmdd[2]) - 1;
    const d = Number(yyyymmdd[3]);
    const date = new Date(y, m, d);
    if (date.getFullYear() === y && date.getMonth() === m && date.getDate() === d) {
      return date;
    }
    return null;
  }
  const parsed = new Date(trimmed);
  return isNaN(parsed.getTime()) ? null : parsed;
}

/** Validate a DD/MM/YYYY date input string (empty string is allowed when optional). */
export function isValidDDMMYYYY(dateStr: string): boolean {
  const trimmed = dateStr.trim();
  if (!trimmed) return false;
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
  if (!m) return false;
  return parseRecordDate(trimmed) !== null;
}

export function createRecordObj(
  name: string,
  amount: number,
  type: "lent" | "borrowed",
  note: string,
  date: string,
  dueDate: string,
): Record {
  const trimmedName = (name || "").trim() || "Unknown";
  const roundedAmount = Number.isFinite(amount) ? round2(amount) : 0;
  const validAmount = roundedAmount > 0 ? roundedAmount : 0;
  const now = new Date().toISOString();
  return {
    id: genId(),
    type: type === "borrowed" ? "borrowed" : "lent",
    name: trimmedName,
    amount: validAmount,
    paid_amount: 0,
    note: note || "",
    date: date || todayStr(),
    due_date: dueDate || "",
    settled: false,
    settled_date: "",
    payments: [],
    created: now,
    updated: now,
  };
}

export const INR_SYMBOLS = new Set(["₹", "Rs.", "Rs", "INR"]);

/** Map currency code "USD" to "$" for display while preserving stored currency codes. */
export function formatCurrencyPrefix(currency: string): string {
  return currency.trim().toUpperCase() === "USD" ? "$" : currency;
}

/** Format a monetary amount with currency-appropriate grouping and compact suffixes. */
export function formatAmount(n: number, currency: string, compact = false): string {
  const safe = Number.isFinite(n) ? n : 0;
  const abs = Math.abs(safe);
  const isInr = INR_SYMBOLS.has(currency.trim());
  const prefix = formatCurrencyPrefix(currency);
  if (compact) {
    if (isInr && abs >= 100000) return `${prefix}${(abs / 100000).toFixed(1)}L`;
    if (!isInr && abs >= 1000000) return `${prefix}${(abs / 1000000).toFixed(1)}M`;
    if (abs >= 1000) return `${prefix}${(abs / 1000).toFixed(1)}K`;
  }
  const hasDecimals = abs % 1 !== 0;
  return `${prefix}${abs.toLocaleString(isInr ? "en-IN" : "en-US", {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

export function getPaymentsSum(record: Pick<Record, "payments">): number {
  return round2(record.payments.reduce((sum, p) => sum + p.amount, 0));
}

export function updateRecordInList(records: Record[], id: string, data: Partial<Record>): Record[] {
  const now = new Date().toISOString();
  const today = todayStr();
  return records.map((r) => {
    if (r.id !== id) return r;
    const roundedCandidate =
      data.amount !== undefined && Number.isFinite(data.amount) ? round2(data.amount) : 0;
    const nextAmount = roundedCandidate > 0 ? roundedCandidate : r.amount;
    const trimmedCandidate = data.name !== undefined ? data.name.trim() : r.name;
    const nextName = trimmedCandidate || r.name;
    const paymentsSum = getPaymentsSum(r);

    let nextPaid = r.paid_amount;
    let nextSettled = r.settled;
    if (data.settled !== undefined) {
      nextSettled = data.settled;
      nextPaid = nextSettled ? nextAmount : paymentsSum;
    } else if (data.amount !== undefined && nextAmount !== r.amount) {
      if (paymentsSum >= nextAmount && nextAmount > 0) {
        nextSettled = true;
        nextPaid = paymentsSum;
      } else if (r.settled && nextAmount > r.amount) {
        // Raising the amount on a settled record re-opens it to actual payments only
        nextSettled = false;
        nextPaid = paymentsSum;
      } else if (r.settled) {
        // Lowering a settled record (e.g. fixing a typo with 0 payments) keeps it settled at new amount
        nextSettled = true;
        nextPaid = nextAmount;
      }
    } else if (paymentsSum >= nextAmount && nextAmount > 0) {
      nextSettled = true;
    }

    const nextSettledDate = nextSettled ? r.settled_date || today : "";
    return {
      ...r,
      ...data,
      name: nextName,
      amount: nextAmount,
      paid_amount: nextPaid,
      settled: nextSettled,
      settled_date: data.settled_date !== undefined ? data.settled_date : nextSettledDate,
      updated: now,
    };
  });
}

export function addPaymentToList(
  records: Record[],
  recordId: string,
  amount: number,
  note: string,
  date: string,
): Record[] {
  const validAmount = round2(amount);
  if (!Number.isFinite(validAmount) || validAmount <= 0) {
    throw new Error("Payment amount must be greater than zero");
  }
  const now = new Date().toISOString();
  const today = todayStr();
  const payment: Payment = {
    id: genId(),
    amount: validAmount,
    date: date || today,
    note: note ? note.trim() : "",
  };
  return records.map((r) => {
    if (r.id !== recordId) return r;
    const newPaid = round2(r.paid_amount + validAmount);
    const autoSettle = newPaid >= r.amount;
    return {
      ...r,
      paid_amount: newPaid,
      payments: [...r.payments, payment],
      settled: autoSettle ? true : r.settled,
      settled_date: autoSettle && !r.settled ? today : r.settled_date,
      updated: now,
    };
  });
}

export function deletePaymentFromList(records: Record[], recordId: string, paymentId: string): Record[] {
  const now = new Date().toISOString();
  return records.map((r) => {
    if (r.id !== recordId) return r;
    const payments = r.payments.filter((p) => p.id !== paymentId);
    const paid_amount = round2(payments.reduce((sum, p) => sum + p.amount, 0));
    const settled = paid_amount >= r.amount && r.amount > 0;
    return {
      ...r,
      payments,
      paid_amount,
      settled,
      settled_date: settled ? r.settled_date : "",
      updated: now,
    };
  });
}

export function markSettledInList(records: Record[], id: string): Record[] {
  const today = todayStr();
  const now = new Date().toISOString();
  return records.map((r) => {
    if (r.id !== id) return r;
    const isSettling = !r.settled;
    const paymentsSum = round2(r.payments.reduce((sum, p) => sum + p.amount, 0));
    return {
      ...r,
      settled: isSettling,
      paid_amount: isSettling ? r.amount : paymentsSum,
      settled_date: isSettling ? today : "",
      updated: now,
    };
  });
}

export function settleAllForInList(records: Record[], name: string): Record[] {
  const today = todayStr();
  const now = new Date().toISOString();
  const target = name.toLowerCase();
  return records.map((r) =>
    r.name.toLowerCase() === target && !r.settled
      ? { ...r, settled: true, paid_amount: r.amount, settled_date: today, updated: now }
      : r,
  );
}

/** Return true when an unsettled record has a due_date strictly before today. */
export function isRecordOverdue(record: Record, now = new Date()): boolean {
  if (record.settled || !record.due_date) return false;
  const due = parseRecordDate(record.due_date);
  if (!due) return false;
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return due.getTime() < startOfToday.getTime();
}

export function renamePersonInList(records: Record[], oldName: string, newName: string): Record[] {
  const trimmed = newName.trim();
  if (!trimmed) return records;
  const now = new Date().toISOString();
  const oldKey = oldName.trim().toLowerCase();
  const newKey = trimmed.toLowerCase();
  return records.map((r) => {
    const k = r.name.toLowerCase();
    // Unify casing across both oldName and any existing same-name merge target
    return k === oldKey || k === newKey ? { ...r, name: trimmed, updated: now } : r;
  });
}

export function filterAndSortRecords(
  records: Record[],
  filter: FilterType,
  search: string,
  sort: SortType,
  person?: string,
  now = new Date(),
): Record[] {
  let result = [...records];
  if (person) {
    const target = person.toLowerCase();
    result = result.filter((r) => r.name.toLowerCase() === target);
  }
  const q = search.trim().toLowerCase();
  if (q) {
    result = result.filter(
      (r) => r.name.toLowerCase().includes(q) || r.note.toLowerCase().includes(q),
    );
  }
  switch (filter) {
    case "lent":
      result = result.filter((r) => r.type === "lent");
      break;
    case "borrowed":
      result = result.filter((r) => r.type === "borrowed");
      break;
    case "pending":
      result = result.filter((r) => !r.settled);
      break;
    case "overdue":
      result = result.filter((r) => isRecordOverdue(r, now));
      break;
    case "settled":
      result = result.filter((r) => r.settled);
      break;
  }
  switch (sort) {
    case "newest":
      result.sort((a, b) => b.created.localeCompare(a.created));
      break;
    case "oldest":
      result.sort((a, b) => a.created.localeCompare(b.created));
      break;
    case "highest":
      result.sort((a, b) => b.amount - a.amount);
      break;
    case "lowest":
      result.sort((a, b) => a.amount - b.amount);
      break;
  }
  return result;
}

export function calculatePeopleStats(records: Record[]): PersonStats[] {
  const map = new Map<string, PersonStats>();
  for (const r of records) {
    const key = r.name.toLowerCase();
    if (!map.has(key)) {
      map.set(key, {
        name: r.name,
        totalLent: 0,
        totalBorrowed: 0,
        netBalance: 0,
        recordCount: 0,
        records: [],
      });
    }
    const p = map.get(key)!;
    p.recordCount++;
    p.records.push(r);
    if (!r.settled) {
      const remaining = round2(Math.max(0, r.amount - r.paid_amount));
      if (r.type === "lent") p.totalLent = round2(p.totalLent + remaining);
      else p.totalBorrowed = round2(p.totalBorrowed + remaining);
    }
  }
  for (const p of map.values()) {
    p.netBalance = round2(p.totalLent - p.totalBorrowed);
  }
  return Array.from(map.values()).sort((a, b) => Math.abs(b.netBalance) - Math.abs(a.netBalance));
}

export function isPersonSettled(
  p: Pick<PersonStats, "totalLent" | "totalBorrowed" | "records">,
): boolean {
  return p.totalLent === 0 && p.totalBorrowed === 0 && p.records.every((r) => r.settled);
}

export function calculateSummary(records: Record[], now = new Date()): Summary {
  let totalLent = 0;
  let totalBorrowed = 0;
  let pendingReceivable = 0;
  let pendingPayable = 0;
  let settledCount = 0;
  let overdueCount = 0;
  let overdueAmount = 0;
  for (const r of records) {
    const remaining = Math.max(0, r.amount - r.paid_amount);
    if (r.type === "lent") {
      totalLent = round2(totalLent + r.amount);
      if (!r.settled) pendingReceivable = round2(pendingReceivable + remaining);
    } else {
      totalBorrowed = round2(totalBorrowed + r.amount);
      if (!r.settled) pendingPayable = round2(pendingPayable + remaining);
    }
    if (r.settled) {
      settledCount++;
    } else if (isRecordOverdue(r, now)) {
      overdueCount++;
      overdueAmount = round2(overdueAmount + remaining);
    }
  }
  return {
    totalLent,
    totalBorrowed,
    netBalance: round2(pendingReceivable - pendingPayable),
    pendingReceivable,
    pendingPayable,
    settlementRate: records.length > 0 ? Math.round((settledCount / records.length) * 100) : 0,
    totalRecords: records.length,
    settledRecords: settledCount,
    overdueCount,
    overdueAmount,
  };
}

export function calculateMonthlyData(records: Record[], now = new Date()): MonthlyData[] {
  const months: MonthlyData[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const label = d.toLocaleString("default", { month: "short" });
    months.push({ month: label, lent: 0, borrowed: 0 });
  }
  for (const r of records) {
    const rDate = parseRecordDate(r.date);
    if (!rDate) continue;
    const diffMonths =
      (now.getFullYear() - rDate.getFullYear()) * 12 + (now.getMonth() - rDate.getMonth());
    if (diffMonths >= 0 && diffMonths <= 5) {
      const idx = 5 - diffMonths;
      if (r.type === "lent") months[idx].lent = round2(months[idx].lent + r.amount);
      else months[idx].borrowed = round2(months[idx].borrowed + r.amount);
    }
  }
  return months;
}

export function sanitizeRestoredRecords(newRecords: unknown[]): Record[] {
  if (!Array.isArray(newRecords)) return [];
  const today = todayStr();
  const seenIds = new Set<string>();
  return newRecords
    .filter(
      (item): item is { [key: string]: unknown } =>
        Boolean(item) && typeof item === "object" && !Array.isArray(item),
    )
    .map((item) => {
      const rawId = typeof item.id === "string" ? item.id.trim() : "";
      let id = rawId || genId();
      while (seenIds.has(id)) {
        id = genId();
      }
      seenIds.add(id);
      const type: "lent" | "borrowed" = item.type === "borrowed" ? "borrowed" : "lent";
      const name = typeof item.name === "string" && item.name.trim() ? item.name.trim() : "Unknown";
      const rawAmt = Number(item.amount);
      const roundedAmt = Number.isFinite(rawAmt) ? round2(rawAmt) : 0;
      const amount = roundedAmt > 0 ? roundedAmt : 0;
      const payments: Payment[] = Array.isArray(item.payments)
        ? item.payments
            .filter(
              (p): p is { [key: string]: unknown } =>
                Boolean(p) && typeof p === "object" && !Array.isArray(p),
            )
            .map((p) => {
              const rawPay = Number(p.amount);
              const payAmt = Number.isFinite(rawPay) ? round2(rawPay) : 0;
              if (payAmt <= 0) return null;
              const rawPayId = typeof p.id === "string" ? p.id.trim() : "";
              return {
                id: rawPayId || genId(),
                amount: payAmt,
                date: typeof p.date === "string" ? p.date : today,
                note: typeof p.note === "string" ? p.note : "",
              };
            })
            .filter((p): p is Payment => p !== null)
        : [];
      const paymentsSum = round2(payments.reduce((s, p) => s + p.amount, 0));
      const rawPaid = Number(item.paid_amount);
      const safePaid = Number.isFinite(rawPaid) && rawPaid > 0 ? rawPaid : 0;
      const paid_amount = round2(Math.max(paymentsSum, safePaid));
      const settled = Boolean(item.settled) || (amount > 0 && paid_amount >= amount);
      const settledDate =
        typeof item.settled_date === "string" && item.settled_date
          ? item.settled_date
          : settled
            ? today
            : "";
      return {
        id,
        type,
        name,
        amount,
        paid_amount,
        note: typeof item.note === "string" ? item.note : "",
        date: typeof item.date === "string" ? item.date : today,
        due_date: typeof item.due_date === "string" ? item.due_date : "",
        settled,
        settled_date: settledDate,
        payments,
        created: typeof item.created === "string" ? item.created : new Date().toISOString(),
        updated: typeof item.updated === "string" ? item.updated : new Date().toISOString(),
      };
    });
}

function sanitizeSettingsFields(raw: unknown): Partial<AppSettings> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {};
  }
  const obj = raw as { [key: string]: unknown };
  const safe: Partial<AppSettings> = {};
  if (typeof obj.profileName === "string" && obj.profileName.trim()) {
    safe.profileName = obj.profileName.trim().slice(0, 60);
  }
  if (typeof obj.currency === "string" && obj.currency.trim()) {
    safe.currency = obj.currency.trim().slice(0, 5);
  }
  if (obj.theme === "dark" || obj.theme === "light" || obj.theme === "system") {
    safe.theme = obj.theme;
  }
  if (typeof obj.profilePhoto === "string" && obj.profilePhoto.trim()) {
    safe.profilePhoto = obj.profilePhoto.trim();
  }
  if (typeof obj.hasCompletedOnboarding === "boolean") {
    safe.hasCompletedOnboarding = obj.hasCompletedOnboarding;
  }
  return safe;
}

/** Allowlist-validate restored settings so untrusted backup JSON cannot inject invalid fields. */
export function sanitizeRestoredSettings(raw: unknown): Partial<AppSettings> {
  return { ...sanitizeSettingsFields(raw), hasCompletedOnboarding: true };
}

export function resolveOnboardingState({
  oRaw,
  rRaw,
  sRaw,
}: {
  oRaw: string | null;
  rRaw: string | null;
  sRaw: string | null;
}) {
  let loadedRecords: Record[] = [];
  let loadedSettings: AppSettings = { ...DEFAULT_SETTINGS };
  let hasValidSettings = false;

  if (rRaw) {
    try {
      const parsed = JSON.parse(rRaw);
      if (Array.isArray(parsed)) loadedRecords = sanitizeRestoredRecords(parsed);
    } catch {
      loadedRecords = [];
    }
  }

  if (sRaw) {
    try {
      const parsed = JSON.parse(sRaw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        hasValidSettings = true;
        loadedSettings = { ...loadedSettings, ...sanitizeSettingsFields(parsed) };
      }
    } catch {
      // ignore corrupted settings
    }
  }

  let hasCompletedOnboarding = false;
  let shouldPersistFlag = false;

  if (oRaw === "true" || loadedSettings.hasCompletedOnboarding === true) {
    hasCompletedOnboarding = true;
  } else if (oRaw === "false") {
    hasCompletedOnboarding = false;
  } else {
    const isExistingUser = loadedRecords.length > 0 || hasValidSettings;
    if (isExistingUser) {
      hasCompletedOnboarding = true;
      shouldPersistFlag = true;
    } else {
      hasCompletedOnboarding = false;
    }
  }

  return { hasCompletedOnboarding, shouldPersistFlag, loadedRecords, loadedSettings };
}

function escapeCsvCell(value: string): string {
  // Neutralize formula injection including leading whitespace or embedded newlines
  const needsPrefix = /^\s*[=+\-@]|^[\t\r]/.test(value);
  const safe = needsPrefix ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

/** Export records as a UTF-8 BOM RFC-4180 CSV string with formula-injection protection. */
export function recordsToCsv(records: Record[], currency: string): string {
  const headers = [
    "Name",
    "Type",
    "Currency",
    "Amount",
    "Paid",
    "Remaining",
    "Status",
    "Date",
    "Due Date",
    "Settled Date",
    "Note",
  ];
  const rows = records.map((r) => {
    const amt = Number.isFinite(Number(r.amount)) ? Number(r.amount) : 0;
    const paid = Number.isFinite(Number(r.paid_amount)) ? Number(r.paid_amount) : 0;
    const remaining = r.settled ? 0 : round2(Math.max(0, amt - paid));
    const status = r.settled ? "Settled" : isRecordOverdue(r) ? "Overdue" : "Pending";
    return [
      r.name || "Unknown",
      r.type === "borrowed" ? "Borrowed" : "Lent",
      currency,
      amt.toFixed(2),
      paid.toFixed(2),
      remaining.toFixed(2),
      status,
      r.date || "",
      r.due_date || "",
      r.settled_date || "",
      r.note || "",
    ]
      .map((cell) => escapeCsvCell(String(cell ?? "")))
      .join(",");
  });
  return "\uFEFF" + [headers.map(escapeCsvCell).join(","), ...rows].join("\n");
}

export interface DueReminderSpec {
  identifier: string;
  title: string;
  body: string;
  triggerDate: Date;
  isAfter9amSameDay: boolean;
}

/** Build a 9:00 AM due-date reminder spec for an unsettled record, or null if not applicable. */
export function buildDueReminderSpec(
  record: Record,
  currency: string,
  now = new Date(),
): DueReminderSpec | null {
  if (record.settled || !record.due_date) return null;
  const due = parseRecordDate(record.due_date);
  if (!due) return null;

  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (due.getTime() < startOfToday.getTime()) return null;

  const triggerDate = new Date(due.getFullYear(), due.getMonth(), due.getDate(), 9, 0, 0, 0);
  const isAfter9amSameDay = triggerDate.getTime() <= now.getTime();
  if (isAfter9amSameDay) {
    triggerDate.setTime(now.getTime() + 60_000);
  }

  const remaining = round2(Math.max(0, record.amount - record.paid_amount));
  const amtText = formatAmount(remaining, currency, false);
  const title =
    record.type === "lent"
      ? `Payment due from ${record.name}`
      : `Payment due to ${record.name}`;
  const body =
    record.type === "lent"
      ? `${record.name} owes you ${amtText} today (${record.due_date}).`
      : `You owe ${record.name} ${amtText} today (${record.due_date}).`;

  return {
    identifier: `due_${record.id}`,
    title,
    body,
    triggerDate,
    isAfter9amSameDay,
  };
}

export interface DueReminderSyncPlan {
  toCancel: string[];
  toSchedule: Array<{ spec: DueReminderSpec; key: string }>;
  nextReminded: string[];
}

/** Compute which due_* notifications to cancel/schedule and prune stale same-day keys. */
export function planDueReminderSync(
  records: Record[],
  currency: string,
  scheduledIds: string[],
  remindedKeys: string[],
  now = new Date(),
): DueReminderSyncPlan {
  const remindedSet = new Set(remindedKeys);
  const activeKeys = new Set(
    records.filter((r) => !r.settled && r.due_date).map((r) => `${r.id}:${r.due_date}`),
  );
  const nextReminded = new Set<string>();
  for (const k of remindedSet) {
    if (activeKeys.has(k)) nextReminded.add(k);
  }

  const preservedSameDayIds = new Set<string>();
  const toSchedule = records
    .map((r) => {
      const spec = buildDueReminderSpec(r, currency, now);
      if (!spec) return null;
      const key = `${r.id}:${r.due_date}`;
      // Never cancel or re-schedule a +60s same-day reminder already active for this due date
      if (spec.isAfter9amSameDay && remindedSet.has(key)) {
        preservedSameDayIds.add(spec.identifier);
        return null;
      }
      return { spec, key };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  const toCancel = scheduledIds.filter(
    (id) => id.startsWith("due_") && !preservedSameDayIds.has(id),
  );

  return { toCancel, toSchedule, nextReminded: Array.from(nextReminded) };
}

export function completeOnboardingState(
  currentSettings: AppSettings,
  prefs?: { profileName?: string; currency?: string; theme?: "system" | "dark" | "light"; profilePhoto?: string },
) {
  const updatedSettings: AppSettings = {
    ...currentSettings,
    ...(prefs?.profileName !== undefined && prefs.profileName.trim()
      ? { profileName: prefs.profileName.trim() }
      : {}),
    ...(prefs?.currency !== undefined && prefs.currency.trim()
      ? { currency: prefs.currency.trim() }
      : {}),
    ...(prefs?.theme ? { theme: prefs.theme } : {}),
    ...(prefs?.profilePhoto !== undefined && prefs.profilePhoto.trim()
      ? { profilePhoto: prefs.profilePhoto.trim() }
      : {}),
    hasCompletedOnboarding: true,
  };
  return { updatedSettings, onboardingFlag: "true" };
}

/** True when the user already has records, finished setup, or customized their profile. */
export function hasConfiguredProfile(currentSettings: AppSettings, currentRecords: Record[]): boolean {
  if (Array.isArray(currentRecords) && currentRecords.length > 0) return true;
  if (currentSettings.hasCompletedOnboarding === true) return true;
  if (currentSettings.profilePhoto && currentSettings.profilePhoto.trim()) return true;
  const name = (currentSettings.profileName || "").trim();
  if (name && name !== DEFAULT_SETTINGS.profileName) return true;
  const currency = (currentSettings.currency || "").trim();
  if (currency && currency !== DEFAULT_SETTINGS.currency) return true;
  if (currentSettings.theme && currentSettings.theme !== DEFAULT_SETTINGS.theme) return true;
  return false;
}

/**
 * Apply default LendLog profile settings when skipping first-time setup,
 * without overwriting an already configured profile or existing user records.
 */
export function skipOnboardingWithDefaults(currentSettings: AppSettings, currentRecords: Record[]) {
  if (hasConfiguredProfile(currentSettings, currentRecords)) {
    return {
      updatedSettings: {
        ...currentSettings,
        hasCompletedOnboarding: true,
      },
      onboardingFlag: "true",
      appliedDefaults: false,
    };
  }
  return {
    updatedSettings: {
      ...currentSettings,
      profileName: "LendLog",
      profilePhoto: DEFAULT_PROFILE_LOGO_URI,
      currency: "USD",
      theme: "dark" as const,
      hasCompletedOnboarding: true,
    },
    onboardingFlag: "true",
    appliedDefaults: true,
  };
}
