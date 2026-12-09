const INR_SYMBOLS = new Set(["₹", "Rs.", "Rs", "INR"]);

/** Format a monetary amount with currency-appropriate grouping and compact suffixes. */
export function formatAmount(n: number, currency: string, compact = false): string {
  const safe = Number.isFinite(n) ? n : 0;
  const abs = Math.abs(safe);
  const isInr = INR_SYMBOLS.has(currency.trim());
  if (compact) {
    if (isInr && abs >= 100000) return `${currency}${(abs / 100000).toFixed(1)}L`;
    if (!isInr && abs >= 1000000) return `${currency}${(abs / 1000000).toFixed(1)}M`;
    if (abs >= 1000) return `${currency}${(abs / 1000).toFixed(1)}K`;
  }
  const hasDecimals = abs % 1 !== 0;
  return `${currency}${abs.toLocaleString(isInr ? "en-IN" : "en-US", {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}
