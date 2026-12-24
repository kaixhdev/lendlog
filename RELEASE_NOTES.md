# LendLog v1.0.9

## What's New
- **120fps Launch Sequence & Seamless Header Morph:** Replaced the static splash screen with a Reanimated 4 UI-thread launch experience (`AnimatedLaunchSplash`) paired with crisp native splash assets, flowing smoothly into the top-left `LendLog` branding across both Dark and Light themes with **Reduce Motion** support.
- **One-Tap Default Setup (`Skip Setup (Use Defaults)`):** Skipping initial onboarding automatically creates a ready-to-use dark-mode profile (`LendLog` name, LendLog logo avatar, and `USD` currency) and navigates straight into the app while protecting any existing profile or records.
- **Swipe Actions & Tap-to-Edit:** Added `ReanimatedSwipeable` gestures on `RecordsScreen` (swipe right to settle/un-settle, swipe left to delete with confirmation) and tap-to-edit on `RecordCard` rows.
- **Faster Record Entry:** Upgraded `AddRecordModal` with live person autocomplete (showing current net balance hints), `Tomorrow` / `7d` / `15d` / `30d` due-date chips with relative-days preview, an inline amount clear button, and inline validation errors, plus a quick `+ Add Record` button inside `PersonModal`.
- **3-Way Theme Picker, Currency Presets & Update Controls:** Extracted an isolated `SettingsModal` in `ProfileScreen` with `Dark | Light | System` theme selection, quick currency preset chips, a manual **Check for Updates** button in About, and a 24-hour cooldown on automatic launch update checks.

## UI, Performance & Accessibility
- **Reanimated 4 UI-Thread Fluidity:** Migrated `CustomTabBar`, `RecordCard`, `PersonCard`, `BarChart`, `PieChart` (animated SVG arc), `Analytics` settlement bar, and Home's in-tree speed-dial FAB menu onto UI-thread worklets.
- **Memoization & List Tuning:** Memoized `StorageContext` / `ThemeContext` providers and derived selectors, removed per-row JS `Animated` mount fades, tuned `FlatList` windowing/batching, and moved horizontal filter/sort chips to `ScrollView` with `keyboardShouldPersistTaps="handled"`.
- **WCAG AA Light Mode & System Bar Polish:** Improved light-mode accent contrast (`#007A30` primary, `#FFFFFF` foreground on primary buttons, `#1D68C4` blue, `#9E5800` orange, `#C92A2A` danger), unified `<StatusBar>` and `SystemUI` background syncing at root `_layout.tsx`, enlarged touch targets (`48dp`), and added `adjustsFontSizeToFit` on large currency figures.

## Reliability & Bug Fixes
- **Ledger, Reminders & Storage Integrity:** Enforced `round2(amount) > 0`, local-midnight `YYYY-MM-DD` date parsing, `isPersonSettled` handling for offsetting balances, `planDueReminderSync` preserving un-fired same-day reminders and pruning stale keys, permission-safe reminder sync, serialized storage reads/writes, and strict semver/URL validation in `lib/updateCheck.ts`.
- **Modals, Backups & Keyboard Handling:** Fixed `PersonModal` edit-timer cancellation and inline rename taps, guarded `AddRecordModal` against double-tap saves, preserved exported cache files for Android share sheets, switched Onboarding Steps 2–3 to `KeyboardAwareScrollView` / `KeyboardStickyView`, and added `2500ms` font-timeout + `3400ms` splash safety fallbacks.
- **CI/CD & Test Coverage:** Added Google Maven Central mirroring and Gradle caching to CI/Release workflows and expanded unit tests to **35 passing tests** across 4 suites.

**Full Changelog:** https://github.com/kaixhdev/lendlog/compare/v1.0.8...v1.0.9
