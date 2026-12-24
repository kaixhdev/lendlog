const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const {
  DEFAULT_PROFILE_LOGO_URI,
  resolveOnboardingState,
  completeOnboardingState,
  skipOnboardingWithDefaults,
  hasConfiguredProfile,
  sanitizeRestoredSettings,
} = require("../lib/ledger.ts");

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

  test("skipOnboardingWithDefaults creates LendLog / USD / dark / default logo profile and persists on restart", () => {
    const initial = { currency: "Rs.", theme: "dark", profileName: "Friend" };
    const { updatedSettings, onboardingFlag, appliedDefaults } = skipOnboardingWithDefaults(initial, []);

    assert.strictEqual(appliedDefaults, true);
    assert.strictEqual(onboardingFlag, "true");
    assert.strictEqual(updatedSettings.profileName, "LendLog");
    assert.strictEqual(updatedSettings.profilePhoto, DEFAULT_PROFILE_LOGO_URI);
    assert.strictEqual(updatedSettings.currency, "USD");
    assert.strictEqual(updatedSettings.theme, "dark");
    assert.strictEqual(updatedSettings.hasCompletedOnboarding, true);

    // Simulate app restart reading persisted AsyncStorage values back
    const restarted = resolveOnboardingState({
      oRaw: onboardingFlag,
      rRaw: null,
      sRaw: JSON.stringify(updatedSettings),
    });
    assert.strictEqual(restarted.hasCompletedOnboarding, true);
    assert.strictEqual(restarted.loadedSettings.profileName, "LendLog");
    assert.strictEqual(restarted.loadedSettings.profilePhoto, DEFAULT_PROFILE_LOGO_URI);
    assert.strictEqual(restarted.loadedSettings.currency, "USD");
    assert.strictEqual(restarted.loadedSettings.theme, "dark");

    // Backup sanitization preserves default logo & USD currency
    const safeRestored = sanitizeRestoredSettings(updatedSettings);
    assert.strictEqual(safeRestored.profilePhoto, DEFAULT_PROFILE_LOGO_URI);
    assert.strictEqual(safeRestored.currency, "USD");
  });

  test("skipOnboardingWithDefaults is idempotent and does not overwrite existing configured profile or records", () => {
    const configured = {
      currency: "₹",
      theme: "light",
      profileName: "Kailash",
      profilePhoto: "file:///doc/avatar.jpg",
      hasCompletedOnboarding: false,
    };
    assert.strictEqual(hasConfiguredProfile(configured, []), true);
    const res1 = skipOnboardingWithDefaults(configured, []);
    assert.strictEqual(res1.appliedDefaults, false);
    assert.strictEqual(res1.updatedSettings.profileName, "Kailash");
    assert.strictEqual(res1.updatedSettings.currency, "₹");
    assert.strictEqual(res1.updatedSettings.theme, "light");
    assert.strictEqual(res1.updatedSettings.profilePhoto, "file:///doc/avatar.jpg");
    assert.strictEqual(res1.updatedSettings.hasCompletedOnboarding, true);

    // Existing records even with default settings must not be overwritten
    const existingRecords = [{ id: "r1", name: "Sam", amount: 100, paid_amount: 0, settled: false }];
    const res2 = skipOnboardingWithDefaults({ currency: "Rs.", theme: "dark", profileName: "Friend" }, existingRecords);
    assert.strictEqual(res2.appliedDefaults, false);
    assert.strictEqual(res2.updatedSettings.profileName, "Friend");
    assert.strictEqual(res2.updatedSettings.currency, "Rs.");

    // Rapid duplicate call on already-skipped profile makes no conflicting overwrite
    const skippedOnce = skipOnboardingWithDefaults({ currency: "Rs.", theme: "dark", profileName: "Friend" }, []);
    const skippedTwice = skipOnboardingWithDefaults(skippedOnce.updatedSettings, []);
    assert.strictEqual(skippedTwice.appliedDefaults, false);
    assert.deepStrictEqual(skippedTwice.updatedSettings, skippedOnce.updatedSettings);
  });

  test("resolveOnboardingState ignores corrupted/non-object sRaw and sanitizes settings fields", () => {
    for (const bad of ["{bad", "null", "[]", "123", '"str"']) {
      const res = resolveOnboardingState({ oRaw: null, rRaw: null, sRaw: bad });
      assert.strictEqual(res.hasCompletedOnboarding, false, `Expected onboarding for sRaw=${bad}`);
      assert.strictEqual(res.shouldPersistFlag, false);
    }

    const valid = resolveOnboardingState({
      oRaw: null,
      rRaw: null,
      sRaw: JSON.stringify({ currency: "$", theme: "invalid", extraField: "drop" }),
    });
    assert.strictEqual(valid.hasCompletedOnboarding, true);
    assert.strictEqual(valid.loadedSettings.currency, "$");
    assert.strictEqual(valid.loadedSettings.theme, "dark");
    assert.strictEqual("extraField" in valid.loadedSettings, false);
  });

  test("hasConfiguredProfile and skipOnboardingWithDefaults preserve non-default theme on Skip", () => {
    for (const theme of ["light", "system"]) {
      const settings = { currency: "Rs.", theme, profileName: "Friend" };
      assert.strictEqual(hasConfiguredProfile(settings, []), true);
      const skipped = skipOnboardingWithDefaults(settings, []);
      assert.strictEqual(skipped.appliedDefaults, false);
      assert.strictEqual(skipped.updatedSettings.theme, theme);
      assert.strictEqual(skipped.updatedSettings.currency, "Rs.");
      assert.strictEqual(skipped.updatedSettings.hasCompletedOnboarding, true);
    }
  });
});
