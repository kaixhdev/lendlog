const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const {
  isNewerVersion,
  parseLatestRelease,
  shouldCheckForUpdates,
  UPDATE_CHECK_COOLDOWN_MS,
} = require("../lib/updateCheck.ts");

describe("LendLog Release Update Check Tests", () => {
  test("isNewerVersion compares semver tags accurately and rejects malformed versions", () => {
    assert.strictEqual(isNewerVersion("v1.0.4", "1.0.3"), true);
    assert.strictEqual(isNewerVersion("1.1.0", "1.0.9"), true);
    assert.strictEqual(isNewerVersion("1.1", "1.0.9"), true);
    assert.strictEqual(isNewerVersion("2.0.0", "1.9.9"), true);
    assert.strictEqual(isNewerVersion("v1.0.3", "1.0.3"), false);
    assert.strictEqual(isNewerVersion("v1.0.2", "1.0.3"), false);
    assert.strictEqual(isNewerVersion("1.0.4a", "1.0.3"), false);
    assert.strictEqual(isNewerVersion("abc", "1.0.3"), false);
    assert.strictEqual(isNewerVersion("", "1.0.3"), false);
  });

  test("parseLatestRelease ignores invalid payloads, drafts, prereleases, same/older versions, and untrusted URLs", () => {
    assert.strictEqual(parseLatestRelease(null, "1.0.3"), null);
    assert.strictEqual(parseLatestRelease("v1.0.4", "1.0.3"), null);
    assert.strictEqual(parseLatestRelease({ tag_name: "   " }, "1.0.3"), null);
    assert.strictEqual(parseLatestRelease({ tag_name: "v1.0.4", draft: true }, "1.0.3"), null);
    assert.strictEqual(parseLatestRelease({ tag_name: "v1.0.4", prerelease: true }, "1.0.3"), null);
    assert.strictEqual(parseLatestRelease({ tag_name: "v1.0.3" }, "1.0.3"), null);

    const valid = parseLatestRelease(
      {
        tag_name: "v1.0.4",
        html_url: "https://github.com/kaixhdev/lendlog/releases/tag/v1.0.4",
        body: "Bug fixes",
      },
      "1.0.3",
    );
    assert.deepStrictEqual(valid, {
      version: "1.0.4",
      releaseUrl: "https://github.com/kaixhdev/lendlog/releases/tag/v1.0.4",
      notes: "Bug fixes",
    });

    const exactRoot = parseLatestRelease(
      { tag_name: "v1.0.4", html_url: "https://github.com/kaixhdev/lendlog" },
      "1.0.3",
    );
    assert.strictEqual(exactRoot.releaseUrl, "https://github.com/kaixhdev/lendlog");

    for (const badUrl of [
      "https://evil.example/apk",
      "https://github.com/evil/repo/releases",
      "https://github.com/kaixhdev/lendlog-evil/releases",
    ]) {
      const untrusted = parseLatestRelease(
        { tag_name: "v1.0.4", html_url: badUrl },
        "1.0.3",
      );
      assert.strictEqual(
        untrusted.releaseUrl,
        "https://github.com/kaixhdev/lendlog/releases/latest",
      );
    }
  });

  test("shouldCheckForUpdates enforces 24h cooldown and handles missing/invalid timestamps", () => {
    const now = 1_700_000_000_000;
    assert.strictEqual(shouldCheckForUpdates(null, now), true);
    assert.strictEqual(shouldCheckForUpdates(undefined, now), true);
    assert.strictEqual(shouldCheckForUpdates(0, now), true);
    assert.strictEqual(shouldCheckForUpdates(NaN, now), true);
    assert.strictEqual(shouldCheckForUpdates(now - UPDATE_CHECK_COOLDOWN_MS + 1000, now), false);
    assert.strictEqual(shouldCheckForUpdates(now - UPDATE_CHECK_COOLDOWN_MS, now), true);
    assert.strictEqual(shouldCheckForUpdates(now + 1000, now), true);
  });
});
