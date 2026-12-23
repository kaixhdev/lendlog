# LendLog v1.0.8

> **Upgrade Note (from v1.0.7 or earlier):** Older releases were signed with per-build ephemeral keys. Starting with **v1.0.8**, LendLog uses a permanent release signing key so all future updates install smoothly in place. If upgrading from v1.0.7 or earlier, please **Export JSON Backup** (`Settings → Backup & Restore`), uninstall the old version once, install v1.0.8, and restore your backup.

## What's New
- **Permanent Release Signing Key:** Switched release builds to a persistent signing certificate so future updates (`v1.0.8+`) upgrade in place without `App not installed` errors.
- **CSV Statement Export:** Export your entire lending ledger as a spreadsheet-safe UTF-8 BOM CSV file (`Export CSV Statement` inside Settings → Backup & Restore) with formula-injection protection (including leading-whitespace formulas).
- **Connected Dashboard & Overdue Alerts:** Home and Analytics now display live overdue counts/amounts and tappable summary cards that jump straight to filtered Transactions (`Lent`, `Borrowed`, `Pending`, `Overdue`), resetting route filter params cleanly between jumps.
- **People Search & Filters:** Search contacts by name and filter by **All**, **Owes You**, **You Owe**, or **Settled**, plus pull-to-refresh on Records, People, and Analytics.
- **Interactive Analytics:** Tap any month in **Monthly Overview** to inspect exact Lent/Borrowed figures, and tap any person in **Top Debtors** / **Top Creditors** to view or settle their balance.
- **Faster Payment & Date Entry:** Added a one-tap **Pay Full** fill button in the payment form, a **Clear** button on the transaction date field, and floating-point-safe quick-amount and decimal payment validation.

## Reliability & Safety Fixes
- **Ledger & Restore Hardening:** Fixed editing amounts on settled records with zero installments, normalized contact casing on rename/merge, deduplicated restored record IDs, validated loaded records on startup, and added safe async error handling on backup restore.
- **Notification & Theme Stability:** Serialized notification sync and deduplicated same-day post-9 AM due-date reminders, and eliminated the startup race condition between `ThemeContext` and `StorageContext`.
- **Confirmations, Contrast & Accessibility:** Added cross-platform confirmation dialogs (`confirmAction`) before deleting records/payments, settling/deleting all contact records, or clearing all data; enlarged icon touch targets to 48dp with accessibility labels; set `light.primaryForeground` to `#000000`; and derived About version dynamically from `package.json`.

**Full Changelog:** https://github.com/kaixhdev/lendlog/compare/v1.0.6...v1.0.8
