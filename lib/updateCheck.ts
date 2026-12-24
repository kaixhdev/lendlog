export interface ReleaseInfo {
  version: string;
  releaseUrl: string;
  notes: string;
}

export const GITHUB_LATEST_RELEASE_API =
  "https://api.github.com/repos/kaixhdev/lendlog/releases/latest";
export const GITHUB_RELEASES_FALLBACK_URL =
  "https://github.com/kaixhdev/lendlog/releases/latest";
export const UPDATE_CHECK_LAST_TS_KEY = "lendlog_last_update_check_ts";
export const UPDATE_CHECK_COOLDOWN_MS = 24 * 60 * 60 * 1000;

/** Return true when enough time has elapsed since the previous automatic release check. */
export function shouldCheckForUpdates(
  lastCheckedMs: number | null | undefined,
  nowMs = Date.now(),
  cooldownMs = UPDATE_CHECK_COOLDOWN_MS,
): boolean {
  if (typeof lastCheckedMs !== "number" || !Number.isFinite(lastCheckedMs) || lastCheckedMs <= 0) {
    return true;
  }
  if (nowMs < lastCheckedMs) return true;
  return nowMs - lastCheckedMs >= cooldownMs;
}

const REPO_URL_PREFIX = "https://github.com/kaixhdev/lendlog";

function parseSemverParts(v: string): number[] | null {
  const clean = v.trim().replace(/^v/i, "").split("-")[0];
  if (!clean) return null;
  const segments = clean.split(".");
  const nums: number[] = [];
  for (const seg of segments) {
    if (!/^\d+$/.test(seg)) return null;
    nums.push(Number(seg));
  }
  return nums;
}

/** Return true when latestTag is strictly newer than currentVersion (semver major.minor.patch). */
export function isNewerVersion(latestTag: string, currentVersion: string): boolean {
  const a = parseSemverParts(latestTag);
  const b = parseSemverParts(currentVersion);
  if (!a || !b) return false;
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    if (av > bv) return true;
    if (av < bv) return false;
  }
  return false;
}

/** Validate a GitHub latest-release API payload and return ReleaseInfo if newer. */
export function parseLatestRelease(payload: unknown, currentVersion: string): ReleaseInfo | null {
  if (!payload || typeof payload !== "object") return null;
  const data = payload as {
    tag_name?: unknown;
    html_url?: unknown;
    body?: unknown;
    draft?: unknown;
    prerelease?: unknown;
  };
  if (data.draft === true || data.prerelease === true) return null;
  if (typeof data.tag_name !== "string" || !data.tag_name.trim()) return null;
  if (!isNewerVersion(data.tag_name, currentVersion)) return null;

  const rawUrl = typeof data.html_url === "string" ? data.html_url.trim() : "";
  const isValidRepoUrl =
    rawUrl === REPO_URL_PREFIX || rawUrl.startsWith(`${REPO_URL_PREFIX}/`);
  const releaseUrl = isValidRepoUrl ? rawUrl : GITHUB_RELEASES_FALLBACK_URL;

  return {
    version: data.tag_name.trim().replace(/^v/i, ""),
    releaseUrl,
    notes: typeof data.body === "string" ? data.body.trim() : "",
  };
}
