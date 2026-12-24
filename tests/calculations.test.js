const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const {
  round2,
  formatAmount,
  parseRecordDate,
  isValidDDMMYYYY,
  isRecordOverdue,
  filterAndSortRecords,
  createRecordObj,
  updateRecordInList,
  addPaymentToList,
  deletePaymentFromList,
  markSettledInList,
  settleAllForInList,
  renamePersonInList,
  calculateSummary,
  calculatePeopleStats,
  isPersonSettled,
  calculateMonthlyData,
  recordsToCsv,
  sanitizeRestoredRecords,
  sanitizeRestoredSettings,
} = require("../lib/ledger.ts");

describe("LendLog Core Calculation & Financial Integrity Tests", () => {
  test("createRecordObj handles names, trimming, and rejects non-finite amounts", () => {
    const rec1 = createRecordObj("  Alice  ", 500, "lent", "", "01/01/2026", "");
    assert.strictEqual(rec1.name, "Alice");
    assert.strictEqual(rec1.amount, 500);
    assert.strictEqual(rec1.settled, false);

    const rec2 = createRecordObj("   ", -100, "borrowed", "", "01/01/2026", "");
    assert.strictEqual(rec2.name, "Unknown");
    assert.strictEqual(rec2.amount, 0);

    const rec3 = createRecordObj("Bob", Infinity, "lent", "", "01/01/2026", "");
    assert.strictEqual(rec3.amount, 0);

    const rec4 = createRecordObj("Bob", 0.004, "lent", "", "01/01/2026", "");
    assert.strictEqual(rec4.amount, 0);
  });

  test("updateRecordInList rejects sub-cent amount, toggles explicit settled, and deletePayment ignores missing ID", () => {
    const rec = { ...createRecordObj("Alice", 100, "lent", "", "01/01/2026", ""), id: "r1" };
    const subCent = updateRecordInList([rec], "r1", { amount: 0.004 });
    assert.strictEqual(subCent[0].amount, 100);

    const settled = updateRecordInList([rec], "r1", { settled: true });
    assert.strictEqual(settled[0].settled, true);
    assert.strictEqual(settled[0].paid_amount, 100);

    const unsettled = updateRecordInList(settled, "r1", { settled: false });
    assert.strictEqual(unsettled[0].settled, false);
    assert.strictEqual(unsettled[0].paid_amount, 0);
    assert.strictEqual(unsettled[0].settled_date, "");

    const withPay = addPaymentToList([rec], "r1", 25, "", "02/01/2026");
    const unchanged = deletePaymentFromList(withPay, "r1", "missing-id");
    assert.strictEqual(unchanged[0].paid_amount, 25);
    assert.strictEqual(unchanged[0].payments.length, 1);
  });

  test("updateRecordInList preserves name on blank input and syncs settled state on amount change", () => {
    const rec = { ...createRecordObj("Alice", 100, "lent", "", "01/01/2026", ""), id: "r1" };
    const paid = addPaymentToList([rec], "r1", 100, "", "02/01/2026");
    assert.strictEqual(paid[0].settled, true);

    const increased = updateRecordInList(paid, "r1", { name: "   ", amount: 200 });
    assert.strictEqual(increased[0].name, "Alice");
    assert.strictEqual(increased[0].amount, 200);
    assert.strictEqual(increased[0].settled, false);
    assert.strictEqual(increased[0].settled_date, "");

    // Settled with 0 installments: lowering updates paid_amount to new total, raising clears phantom paid_amount
    const manualSettled = markSettledInList(
      [{ ...createRecordObj("Bob", 500, "lent", "", "01/01/2026", ""), id: "r2" }],
      "r2",
    );
    const lowered = updateRecordInList(manualSettled, "r2", { amount: 400 });
    assert.strictEqual(lowered[0].settled, true);
    assert.strictEqual(lowered[0].paid_amount, 400);

    const raised = updateRecordInList(lowered, "r2", { amount: 600 });
    assert.strictEqual(raised[0].settled, false);
    assert.strictEqual(raised[0].paid_amount, 0);
    assert.strictEqual(raised[0].settled_date, "");
  });

  test("addPaymentToList updates paid_amount with round2 precision and auto-settles", () => {
    let list = [{ ...createRecordObj("Bob", 100.5, "lent", "", "01/01/2026", ""), id: "r1" }];
    list = addPaymentToList(list, "r1", 40.25, "Part 1", "02/01/2026");
    assert.strictEqual(list[0].paid_amount, 40.25);
    assert.strictEqual(list[0].settled, false);

    list = addPaymentToList(list, "r1", 60.25, "Part 2", "03/01/2026");
    assert.strictEqual(list[0].paid_amount, 100.5);
    assert.strictEqual(list[0].settled, true);
    assert.ok(list[0].settled_date);
  });

  test("addPaymentToList rejects zero, negative, or non-finite amounts", () => {
    const list = [{ ...createRecordObj("Bob", 100, "lent", "", "01/01/2026", ""), id: "r1" }];
    assert.throws(() => addPaymentToList(list, "r1", 0, "", ""), /greater than zero/);
    assert.throws(() => addPaymentToList(list, "r1", -50, "", ""), /greater than zero/);
    assert.throws(() => addPaymentToList(list, "r1", Infinity, "", ""), /greater than zero/);
  });

  test("deletePaymentFromList recalculates paid_amount and auto-unsettles", () => {
    let list = [{ ...createRecordObj("Charlie", 100, "lent", "", "01/01/2026", ""), id: "r1" }];
    list = addPaymentToList(list, "r1", 60, "First", "");
    list = addPaymentToList(list, "r1", 40, "Second", "");
    assert.strictEqual(list[0].settled, true);

    const secondId = list[0].payments[1].id;
    list = deletePaymentFromList(list, "r1", secondId);
    assert.strictEqual(list[0].paid_amount, 60);
    assert.strictEqual(list[0].settled, false);
    assert.strictEqual(list[0].settled_date, "");
  });

  test("markSettledInList toggles settled status and restores actual payments on un-settle", () => {
    let list = [{ ...createRecordObj("Dave", 200, "lent", "", "01/01/2026", ""), id: "r1" }];
    list = addPaymentToList(list, "r1", 50, "Deposit", "");
    list = markSettledInList(list, "r1");
    assert.strictEqual(list[0].settled, true);
    assert.strictEqual(list[0].paid_amount, 200);

    list = markSettledInList(list, "r1");
    assert.strictEqual(list[0].settled, false);
    assert.strictEqual(list[0].paid_amount, 50);
  });

  test("settleAllForInList settles all unsettled records for a person", () => {
    const list = [
      { ...createRecordObj("Eve", 100, "lent", "", "01/01/2026", ""), id: "1" },
      { ...createRecordObj("eve", 50, "borrowed", "", "01/01/2026", ""), id: "2" },
      { ...createRecordObj("Frank", 300, "lent", "", "01/01/2026", ""), id: "3" },
    ];
    const settled = settleAllForInList(list, "EVE");
    assert.strictEqual(settled[0].settled, true);
    assert.strictEqual(settled[1].settled, true);
    assert.strictEqual(settled[2].settled, false);
  });

  test("calculateSummary avoids floating point drift on decimals", () => {
    const list = [
      { ...createRecordObj("A", 0.1, "lent", "", "01/01/2026", ""), id: "1" },
      { ...createRecordObj("B", 0.2, "lent", "", "01/01/2026", ""), id: "2" },
      { ...createRecordObj("C", 0.3, "borrowed", "", "01/01/2026", ""), id: "3" },
    ];
    const summary = calculateSummary(list);
    assert.strictEqual(summary.totalLent, 0.3);
    assert.strictEqual(summary.netBalance, 0);
  });

  test("calculatePeopleStats aggregates fractional and large balances", () => {
    const list = [
      { ...createRecordObj("Alice", 1000.33, "lent", "", "01/01/2026", ""), id: "1" },
      { ...createRecordObj("Alice", 400.11, "borrowed", "", "01/01/2026", ""), id: "2" },
    ];
    const people = calculatePeopleStats(list);
    assert.strictEqual(people.length, 1);
    assert.strictEqual(people[0].netBalance, 600.22);
    assert.strictEqual(isPersonSettled(people[0]), false);

    // Offsetting unsettled balances (netBalance === 0) must NOT be treated as settled
    const offsetList = [
      { ...createRecordObj("Sam", 500, "lent", "", "01/01/2026", ""), id: "o1" },
      { ...createRecordObj("Sam", 500, "borrowed", "", "01/01/2026", ""), id: "o2" },
    ];
    const offsetPeople = calculatePeopleStats(offsetList);
    assert.strictEqual(offsetPeople[0].netBalance, 0);
    assert.strictEqual(offsetPeople[0].totalLent, 500);
    assert.strictEqual(offsetPeople[0].totalBorrowed, 500);
    assert.strictEqual(isPersonSettled(offsetPeople[0]), false);

    const settledOffset = calculatePeopleStats(settleAllForInList(offsetList, "Sam"));
    assert.strictEqual(isPersonSettled(settledOffset[0]), true);
  });

  test("sanitizeRestoredRecords and sanitizeRestoredSettings reject corrupted/untrusted fields", () => {
    const sanitized = sanitizeRestoredRecords([
      null,
      "primitive",
      123,
      ["array"],
      {
        id: "dup",
        name: "  ",
        amount: "Infinity",
        paid_amount: -10,
        payments: [null, "bad", { amount: "bad" }, { amount: 0 }, { amount: 0.004 }, { id: "  ", amount: 25 }],
      },
      { id: "dup", name: "Bob", amount: 200 },
      { id: "   ", name: "SubCent", amount: 0.004 },
    ]);
    assert.strictEqual(sanitized.length, 3);
    assert.strictEqual(sanitized[0].name, "Unknown");
    assert.strictEqual(sanitized[0].amount, 0);
    assert.strictEqual(sanitized[0].payments.length, 1);
    assert.strictEqual(sanitized[0].payments[0].amount, 25);
    assert.ok(sanitized[0].payments[0].id.trim().length > 0);
    assert.strictEqual(sanitized[0].paid_amount, 25);
    assert.notStrictEqual(sanitized[0].id, sanitized[1].id, "Duplicate IDs must be deduplicated");
    assert.ok(sanitized[2].id.trim().length > 0, "Whitespace ID must be replaced");
    assert.strictEqual(sanitized[2].amount, 0, "Sub-cent amount must become 0");

    const safeSettings = sanitizeRestoredSettings({
      profileName: "  Kai  ",
      currency: "$",
      theme: "evil",
      extraProp: "should-be-dropped",
    });
    assert.strictEqual(safeSettings.profileName, "Kai");
    assert.strictEqual(safeSettings.currency, "$");
    assert.strictEqual(safeSettings.theme, undefined);
    assert.strictEqual("extraProp" in safeSettings, false);
  });

  test("parseRecordDate and isValidDDMMYYYY reject calendar overflow like 31/02/2026", () => {
    const d1 = parseRecordDate("25/12/2026");
    assert.strictEqual(d1.getFullYear(), 2026);
    assert.strictEqual(d1.getMonth(), 11);
    assert.strictEqual(d1.getDate(), 25);

    assert.strictEqual(parseRecordDate("31/02/2026"), null);
    assert.strictEqual(isValidDDMMYYYY("31/02/2026"), false);
    assert.strictEqual(isValidDDMMYYYY("28/02/2026"), true);
    assert.strictEqual(round2(1.005), 1.01);

    const isoLocal = parseRecordDate("2026-12-09");
    assert.ok(isoLocal);
    assert.strictEqual(isoLocal.getFullYear(), 2026);
    assert.strictEqual(isoLocal.getMonth(), 11);
    assert.strictEqual(isoLocal.getDate(), 9);
    assert.strictEqual(isoLocal.getHours(), 0);
    assert.strictEqual(parseRecordDate("2026-02-31"), null);
  });

  test("isRecordOverdue and overdue filter flag unsettled past-due records only", () => {
    const now = new Date(2026, 11, 9); // 09/12/2026
    const overdueRec = { ...createRecordObj("A", 100, "lent", "", "01/12/2026", "05/12/2026"), id: "1" };
    const dueTodayRec = { ...createRecordObj("B", 100, "lent", "", "01/12/2026", "09/12/2026"), id: "2" };
    const settledOverdue = { ...overdueRec, id: "3", settled: true };

    assert.strictEqual(isRecordOverdue(overdueRec, now), true);
    assert.strictEqual(isRecordOverdue(dueTodayRec, now), false);
    assert.strictEqual(isRecordOverdue(settledOverdue, now), false);

    const filtered = filterAndSortRecords([overdueRec, settledOverdue], "overdue", "", "newest", undefined, now);
    assert.strictEqual(filtered.length, 1);
    assert.strictEqual(filtered[0].id, "1");

    const summary = calculateSummary([overdueRec, dueTodayRec, settledOverdue], now);
    assert.strictEqual(summary.overdueCount, 1);
    assert.strictEqual(summary.overdueAmount, 100);
  });

  test("recordsToCsv escapes quotes, commas, leading-space formulas, and includes UTF-8 BOM", () => {
    const rec = {
      ...createRecordObj("Alice", 1500, "lent", "Lunch, with \"Bob\"", "01/12/2026", "05/12/2026"),
      id: "csv1",
      name: " =cmd|\"calc\"",
    };
    const csv = recordsToCsv([rec], "₹");
    assert.ok(csv.startsWith("\uFEFF"), "Expected UTF-8 BOM for Excel compatibility");
    const lines = csv.slice(1).split("\n");
    assert.strictEqual(lines.length, 2);
    assert.ok(lines[0].includes('"Name","Type","Currency"'));
    assert.ok(lines[1].startsWith('"\' =cmd|""calc"""'));
    assert.ok(lines[1].includes('"Lunch, with ""Bob"""'));
    assert.strictEqual(recordsToCsv([], "$").slice(1).split("\n").length, 1);

    const formulaPrefixes = ["+1", "-1", "@SUM", "\tcmd", "\rcmd"].map((n, idx) => ({
      ...createRecordObj("User", 10, "lent", "", "01/01/2020", "02/01/2020"),
      id: `f${idx}`,
      name: n,
      settled: idx === 0,
    }));
    const csv2 = recordsToCsv(formulaPrefixes, "$");
    const rows2 = csv2.slice(1).split("\n").slice(1);
    assert.ok(rows2[0].includes('"\'+1"') && rows2[0].includes('"Settled"'));
    assert.ok(rows2[1].includes('"\'-1"') && rows2[1].includes('"Overdue"'));
    assert.ok(rows2[2].includes('"\'@SUM"'));
    assert.ok(rows2[3].includes('"\'\tcmd"'));
    assert.ok(rows2[4].includes('"\'\rcmd"'));
  });

  test("formatAmount formats INR (L/K/en-IN) vs USD (M/K/en-US) and handles NaN/negatives", () => {
    assert.strictEqual(formatAmount(150000, "₹", true), "₹1.5L");
    assert.strictEqual(formatAmount(150000, "$", true), "$150.0K");
    assert.strictEqual(formatAmount(150000, "USD", true), "$150.0K");
    assert.strictEqual(formatAmount(2500000, "$", true), "$2.5M");
    assert.strictEqual(formatAmount(125000, "₹", false), "₹1,25,000");
    assert.strictEqual(formatAmount(125000, "$", false), "$125,000");
    assert.strictEqual(formatAmount(125000, "USD", false), "$125,000");
    assert.strictEqual(formatAmount(0, "USD", true), "$0");
    assert.strictEqual(formatAmount(NaN, "$", false), "$0");
    assert.strictEqual(formatAmount(-42.5, "$", false), "$42.50");
  });

  test("renamePersonInList merges case-insensitively with uniform casing and ignores blank names", () => {
    const list = [
      { ...createRecordObj("Alice", 100, "lent", "", "01/12/2026", ""), id: "1" },
      { ...createRecordObj("bob", 200, "borrowed", "", "02/12/2026", ""), id: "2" },
    ];
    assert.strictEqual(renamePersonInList(list, "Alice", "   ")[0].name, "Alice");
    const merged = renamePersonInList(list, "Alice", "Bob");
    assert.strictEqual(merged[0].name, "Bob");
    assert.strictEqual(merged[1].name, "Bob");
  });

  test("calculateMonthlyData buckets 6 months accurately and filterAndSortRecords handles search and sort", () => {
    const now = new Date(2026, 11, 15);
    const r1 = { ...createRecordObj("Alice", 100, "lent", "dinner", "10/12/2026", ""), id: "1", created: "2026-12-10T00:00:00Z" };
    const r2 = { ...createRecordObj("Bob", 300, "borrowed", "rent", "15/11/2026", ""), id: "2", created: "2026-11-15T00:00:00Z" };
    const oldRec = { ...createRecordObj("Old", 999, "lent", "", "01/01/2025", ""), id: "3" };
    const futureRec = { ...createRecordObj("Future", 888, "lent", "", "01/01/2027", ""), id: "4" };
    const badDateRec = { ...createRecordObj("Bad", 777, "lent", "", "31/02/2026", ""), id: "5" };
    const months = calculateMonthlyData([r1, r2, oldRec, futureRec, badDateRec], now);
    assert.strictEqual(months.length, 6);
    assert.strictEqual(months[5].lent, 100);
    assert.strictEqual(months[4].borrowed, 300);
    assert.strictEqual(months.reduce((s, m) => s + m.lent + m.borrowed, 0), 400);

    assert.strictEqual(filterAndSortRecords([r1, r2], "all", "rent", "newest", undefined, now).length, 1);
    const sorted = filterAndSortRecords([r1, r2], "all", "", "highest", undefined, now);
    assert.strictEqual(sorted[0].id, "2");
  });
});
