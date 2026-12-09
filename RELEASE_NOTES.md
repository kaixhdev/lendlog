# LendLog v1.0.6

## What's New
- **First-Time Setup Notification Prompt:** Requests notification permission during the onboarding setup wizard so due-date reminders work out of the box.
- **Automated Release Notes:** Release builds now publish structured release notes directly from `RELEASE_NOTES.md`.
- **In-App Update Check & Prompt:** Checks GitHub Releases on launch and shows an **Update Available** pop-up with a direct **Update Now** button to open the release page.
- **Due-Date Notification Reminders:** Schedules local 9:00 AM reminders on the due date for unsettled records (`expo-notifications`), automatically rescheduling or canceling when payments are logged or records are settled.
- **Overdue Tracking & Filter:** Past-due unsettled records display a red `OVERDUE` badge and can be filtered with the **Overdue** chip in Transactions.
- **Settings Inside Profile:** Moved Currency, Appearance, Backup & Restore, Setup Wizard, and Danger Zone into a dedicated **Settings** modal (gear icon) inside Profile, ordered **Data Summary → Settings → About**.

## UI & UX Improvements
- **Real SVG Donut Chart:** Replaced the horizontal bar in Analytics with a true SVG donut chart (`react-native-svg`).
- **Accessibility & Light Mode Polish:** Improved muted text contrast (`text3`) to meet WCAG AA, enriched light-mode green (`#009E3E` / `#DCFCE7`), enlarged interactive buttons to 48dp touch targets, replaced text arrows with Feather icons, and added `-1d` / `+1d` date steppers.
- **Currency-Aware Formatting:** Uses Indian numbering (`L` / `en-IN`) for INR (`₹`, `Rs.`, `INR`) and `M` / `en-US` for other currencies.
- **Play Store-Style README & HQ Screenshots:** Refreshed project documentation and screenshots.

## Security & Reliability Fixes
- **Signed Release APKs:** Removed the public `debug.keystore` fallback from release builds; CI and Release workflows sign APKs via repository secrets or an ephemeral runner keystore.
- **Static Server Hardening (`server/serve.js`):** Added HTML escaping to prevent reflected XSS via request headers, handled malformed URLs safely, and enforced `path.sep` boundaries for static files.
- **Serialized Storage & Input Validation:** Added a write queue to prevent concurrent edits from overwriting each other, guarded against `NaN`/`Infinity` amounts and calendar date overflows (e.g. `31/02`), synced `settled_date` on edits, allowlist-validated restored settings, and synced `ThemeContext` with `StorageContext`.
- **Backup & Photo Persistence:** Exported JSON backups via cache (cleaned up after sharing) and copied picked profile photos to permanent app storage.
- **Code Cleanup & Tests:** Removed unreachable `settings.tsx` and unused `zod` / `@tanstack/react-query` dependencies, unified duplicate formatters, and wired all 22 unit tests directly to `lib/`.

**Full Changelog:** https://github.com/kaixhdev/lendlog/compare/v1.0.5...v1.0.6
