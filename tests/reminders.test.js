const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const { createRecordObj, buildDueReminderSpec, planDueReminderSync } = require("../lib/ledger.ts");

describe("LendLog Due Date Reminder Tests", () => {
  test("buildDueReminderSpec schedules 9 AM reminder for future due date", () => {
    const now = new Date(2026, 11, 9, 10, 0, 0); // 09/12/2026 10:00
    const rec = { ...createRecordObj("Alice", 500, "lent", "", "09/12/2026", "12/12/2026"), id: "r1" };
    const spec = buildDueReminderSpec(rec, "$", now);
    assert.ok(spec);
    assert.strictEqual(spec.identifier, "due_r1");
    assert.strictEqual(spec.title, "Payment due from Alice");
    assert.ok(spec.body.includes("$500"));
    assert.strictEqual(spec.triggerDate.getFullYear(), 2026);
    assert.strictEqual(spec.triggerDate.getMonth(), 11);
    assert.strictEqual(spec.triggerDate.getDate(), 12);
    assert.strictEqual(spec.triggerDate.getHours(), 9);
  });

  test("buildDueReminderSpec handles YYYY-MM-DD due date in local time", () => {
    const now = new Date(2026, 11, 9, 10, 0, 0); // local 2026-12-09 10:00
    const rec = { ...createRecordObj("Alice", 200, "lent", "", "09/12/2026", "2026-12-09"), id: "iso1" };
    const spec = buildDueReminderSpec(rec, "$", now);
    assert.ok(spec);
    assert.strictEqual(spec.isAfter9amSameDay, true);
  });

  test("buildDueReminderSpec returns null for settled, missing, or past due dates", () => {
    const now = new Date(2026, 11, 9, 10, 0, 0);
    const settled = { ...createRecordObj("Bob", 100, "borrowed", "", "01/12/2026", "12/12/2026"), id: "r2", settled: true };
    const noDue = { ...createRecordObj("Bob", 100, "borrowed", "", "01/12/2026", ""), id: "r3" };
    const pastDue = { ...createRecordObj("Bob", 100, "borrowed", "", "01/12/2026", "05/12/2026"), id: "r4" };

    assert.strictEqual(buildDueReminderSpec(settled, "$", now), null);
    assert.strictEqual(buildDueReminderSpec(noDue, "$", now), null);
    assert.strictEqual(buildDueReminderSpec(pastDue, "$", now), null);
  });

  test("buildDueReminderSpec formats INR amounts with Indian digit grouping and handles same-day triggers", () => {
    const morning = new Date(2026, 11, 9, 7, 30, 0);
    const afternoon = new Date(2026, 11, 9, 14, 0, 0);
    const rec = { ...createRecordObj("Rohan", 125000, "lent", "", "09/12/2026", "12/12/2026"), id: "r5" };
    const spec = buildDueReminderSpec(rec, "₹", morning);
    assert.ok(spec);
    assert.strictEqual(spec.isAfter9amSameDay, false);
    assert.ok(spec.body.includes("₹1,25,000"), `Expected Indian grouping, got: ${spec.body}`);

    const sameDayRec = { ...createRecordObj("Maya", 250, "borrowed", "", "09/12/2026", "09/12/2026"), id: "r6" };
    const before9 = buildDueReminderSpec(sameDayRec, "$", morning);
    assert.ok(before9);
    assert.strictEqual(before9.isAfter9amSameDay, false);
    assert.strictEqual(before9.title, "Payment due to Maya");
    assert.strictEqual(before9.triggerDate.getHours(), 9);

    const after9 = buildDueReminderSpec(sameDayRec, "$", afternoon);
    assert.ok(after9);
    assert.strictEqual(after9.isAfter9amSameDay, true);
    assert.ok(after9.triggerDate.getTime() > afternoon.getTime());
  });

  test("planDueReminderSync preserves pending same-day reminder, cancels changed/deleted, and prunes stale keys even when empty", () => {
    const afternoon = new Date(2026, 11, 9, 14, 0, 0);
    const sameDayRec = { ...createRecordObj("Maya", 250, "borrowed", "", "09/12/2026", "09/12/2026"), id: "r6" };
    const plan = planDueReminderSync(
      [sameDayRec],
      "$",
      ["due_r6", "due_deleted", "other_notif"],
      ["r6:09/12/2026", "stale:01/12/2026"],
      afternoon,
    );
    assert.deepStrictEqual(plan.toCancel, ["due_deleted"]);
    assert.strictEqual(plan.toSchedule.length, 0);
    assert.deepStrictEqual(plan.nextReminded, ["r6:09/12/2026"]);

    // Changing due_date cancels old reminder and schedules new one
    const movedRec = { ...sameDayRec, due_date: "10/12/2026" };
    const movedPlan = planDueReminderSync([movedRec], "$", ["due_r6"], ["r6:09/12/2026"], afternoon);
    assert.deepStrictEqual(movedPlan.toCancel, ["due_r6"]);
    assert.strictEqual(movedPlan.toSchedule.length, 1);
    assert.deepStrictEqual(movedPlan.nextReminded, []);

    // Settling all records leaves toSchedule empty while still pruning stale reminded keys
    const settledRec = { ...sameDayRec, settled: true };
    const emptyPlan = planDueReminderSync([settledRec], "$", ["due_r6"], ["r6:09/12/2026"], afternoon);
    assert.deepStrictEqual(emptyPlan.toCancel, ["due_r6"]);
    assert.strictEqual(emptyPlan.toSchedule.length, 0);
    assert.deepStrictEqual(emptyPlan.nextReminded, []);
  });
});
