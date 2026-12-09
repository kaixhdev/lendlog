const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const { isNewerVersion, parseLatestRelease } = require("../lib/updateCheck.ts");

describe("LendLog Release Update Check Tests", () => {
  test("isNewerVersion compares semver tags accurately", () => {
    assert.strictEqual(isNewerVersion("v1.0.4", "1.0.3"), true);
    assert.strictEqual(isNewerVersion("1.1.0", "1.0.9"), true);
    assert.strictEqual(isNewerVersion("2.0.0", "1.9.9"), true);
    assert.strictEqual(isNewerVersion("v1.0.3", "1.0.3"), false);
    assert.strictEqual(isNewerVersion("v1.0.2", "1.0.3"), false);
  });

  test("parseLatestRelease ignores drafts, prereleases, same/older versions, and untrusted URLs", () => {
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

    const untrustedUrl = parseLatestRelease(
      { tag_name: "v1.0.4", html_url: "https://evil.example/apk" },
      "1.0.3",
    );
    assert.strictEqual(
      untrustedUrl.releaseUrl,
      "https://github.com/kaixhdev/lendlog/releases/latest",
    );
  });
});
