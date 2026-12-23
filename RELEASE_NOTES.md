# LendLog v1.0.7

## What's New
- **CSV Statement Export:** Export your entire lending ledger as a spreadsheet-safe CSV file (`Export CSV Statement` inside Settings → Backup & Restore) with formula-injection protection.
- **Connected Dashboard & Overdue Alerts:** Home and Analytics now display live overdue counts/amounts and tappable summary cards that jump straight to filtered Transactions (`Lent`, `Borrowed`, `Pending`, `Overdue`).
- **People Search & Filters:** Search contacts by name and filter by **All**, **Owes You**, **You Owe**, or **Settled**, plus pull-to-refresh on Records, People, and Analytics.
- **Interactive Analytics:** Tap any month in **Monthly Overview** to inspect exact Lent/Borrowed figures, and tap any person in **Top Debtors** / **Top Creditors** to view or settle their balance.
- **Faster Payment & Date Entry:** Added a one-tap **Pay Full** fill button in the payment form, a **Clear** button on the transaction date field, and floating-point-safe quick-amount additions.

## Reliability & Safety Fixes
- **Delete Confirmations:** Added cross-platform confirmation dialogs before deleting records or recorded payments to prevent accidental data loss.
- **Live Contact Modal State:** `PersonModal` now reads live balances from storage, cleans up confirmation timers on close/unmount, and includes a **Show all** toggle for contacts with more than 8 transactions.
- **Consistent Contrast & Formatting:** Set `light.primaryForeground` to `#000000` for WCAG AA button contrast in light mode, unified INR digit grouping in due-date notification reminders, and derived the About screen version dynamically from app config.

**Full Changelog:** https://github.com/kaixhdev/lendlog/compare/v1.0.6...v1.0.7
