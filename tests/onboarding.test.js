const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const { resolveOnboardingState, completeOnboardingState } = require("../lib/ledger.ts");

describe("LendLog Onboarding & Existing User Protection Tests", () => {
  test("Fresh install: wizard runs when no records, settings, or flags exist", () => {
    const result = resolveOnboardingState({ oRaw: null, rRaw: null, sRaw: null });
    assert.strictEqual(result.hasCompletedOnboarding, false);
    assert.strictEqual(result.shouldPersistFlag, false);
    assert.strictEqual(result.loadedSettings.currency, "Rs.");
    assert.strictEqual(result.loadedSettings.profileName, "Friend");
  });

  test("Existing user with records: auto-migrates to completed onboarding and does NOT wipe data", () => {
    const existingRecords = JSON.stringify([
      { id: "1", name: "Kailash", amount: 500, paid_amount: 150.5, settled: false },
    ]);
    const result = resolveOnboardingState({ oRaw: null, rRaw: existingRecords, sRaw: null });
    assert.strictEqual(result.hasCompletedOnboarding, true);
    assert.strictEqual(result.shouldPersistFlag, true);
    assert.strictEqual(result.loadedRecords.length, 1);
    assert.strictEqual(result.loadedRecords[0].name, "Kailash");
  });

  test("Existing user with settings only: auto-migrates to completed onboarding", () => {
    const existingSettings = JSON.stringify({ currency: "$", theme: "dark", profileName: "Alex" });
    const result = resolveOnboardingState({ oRaw: null, rRaw: null, sRaw: existingSettings });
    assert.strictEqual(result.hasCompletedOnboarding, true);
    assert.strictEqual(result.shouldPersistFlag, true);
    assert.strictEqual(result.loadedSettings.profileName, "Alex");
    assert.strictEqual(result.loadedSettings.currency, "$");
  });

  test("User who previously completed onboarding: loads flag correctly", () => {
    const result = resolveOnboardingState({ oRaw: "true", rRaw: null, sRaw: null });
    assert.strictEqual(result.hasCompletedOnboarding, true);
  });

  test("User with explicit false onboarding flag: remains in onboarding state", () => {
    const result = resolveOnboardingState({ oRaw: "false", rRaw: null, sRaw: null });
    assert.strictEqual(result.hasCompletedOnboarding, false);
  });

  test("completeOnboardingState updates preferences, trims inputs, and marks flag true", () => {
    const initial = { currency: "Rs.", theme: "dark", profileName: "Friend" };
    const { updatedSettings, onboardingFlag } = completeOnboardingState(initial, {
      profileName: "  Sarah Connor  ",
      currency: "₹",
      theme: "light",
    });

    assert.strictEqual(updatedSettings.profileName, "Sarah Connor");
    assert.strictEqual(updatedSettings.currency, "₹");
    assert.strictEqual(updatedSettings.theme, "light");
    assert.strictEqual(updatedSettings.hasCompletedOnboarding, true);
    assert.strictEqual(onboardingFlag, "true");
  });
});
