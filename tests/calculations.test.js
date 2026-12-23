const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const {
  round2,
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
  calculateSummary,
  calculatePeopleStats,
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
  });

  test("sanitizeRestoredRecords and sanitizeRestoredSettings reject corrupted/untrusted fields", () => {
    const sanitized = sanitizeRestoredRecords([
      null,
      { name: "  ", amount: "Infinity", paid_amount: -10, payments: [{ amount: "bad" }] },
    ]);
    assert.strictEqual(sanitized.length, 1);
    assert.strictEqual(sanitized[0].name, "Unknown");
    assert.strictEqual(sanitized[0].amount, 0);
    assert.strictEqual(sanitized[0].paid_amount, 0);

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
  });

  test("isRecordOverdue and overdue filter flag unsettled past-due records only", () => {
    const now = new Date(2026, 11, 9); // 09/12/2026
    const overdueRec = { ...createRecordObj("A", 100, "lent", "", "01/12/2026", "05/12/2026"), id: "1" };
    const dueTodayRec = { ...createRecordObj("B", 100, "lent", "", "01/12/2026", "09/12/2026"), id: "2" };
    const settledOverdue = { ...overdueRec, id: "3", settled: true };

    assert.strictEqual(isRecordOverdue(overdueRec, now), true);
    assert.strictEqual(isRecordOverdue(dueTodayRec, now), false);
    assert.strictEqual(isRecordOverdue(settledOverdue, now), false);

    const filtered = filterAndSortRecords([overdueRec, settledOverdue], "overdue", "", "newest");
    assert.strictEqual(filtered.length, 1);
    assert.strictEqual(filtered[0].id, "1");

    const summary = calculateSummary([overdueRec, dueTodayRec, settledOverdue], now);
    assert.strictEqual(summary.overdueCount, 1);
    assert.strictEqual(summary.overdueAmount, 100);
  });

  test("recordsToCsv escapes quotes, commas, and neutralizes spreadsheet formula injection", () => {
    const rec = {
      ...createRecordObj('=cmd|"calc"', 1500, "lent", "Lunch, with \"Bob\"", "01/12/2026", "05/12/2026"),
      id: "csv1",
    };
    const csv = recordsToCsv([rec], "$");
    const lines = csv.split("\n");
    assert.strictEqual(lines.length, 2);
    assert.ok(lines[0].includes('"Name","Type","Currency"'));
    assert.ok(lines[1].startsWith('"\'=cmd|""calc"""'));
    assert.ok(lines[1].includes('"Lunch, with ""Bob"""'));
  });
});
