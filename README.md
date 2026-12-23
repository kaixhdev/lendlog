<div align="center">

<img src="screenshots/screen-logo.png" width="180" alt="LendLog Logo"/>

# LendLog

### Track what you lend. Remember what you borrow.

A private, offline-first personal lending tracker for Android, iOS, and Web — built with Expo & React Native.  
No accounts. No cloud servers. No ads. Your financial records never leave your device.

<p align="center">
  <a href="https://github.com/kaixhdev/lendlog/releases/latest">
    <img src="https://img.shields.io/badge/Download_APK-Latest_Release-00C853?style=for-the-badge&logo=android&logoColor=white" alt="Download APK"/>
  </a>
  <img src="https://img.shields.io/badge/Version-1.0.7-181818?style=for-the-badge" alt="Version 1.0.7"/>
  <img src="https://img.shields.io/badge/100%25_Offline-No_Trackers-181818?style=for-the-badge" alt="100% Offline"/>
  <img src="https://img.shields.io/badge/License-MIT-181818?style=for-the-badge" alt="MIT License"/>
</p>

<p align="center">
  <a href="https://rookieenough.github.io/Orion-Data/redirect.html?id=lendlog&icon=https%3A%2F%2Fraw.githubusercontent.com%2Fkaixhdev%2Flendlog%2Frefs%2Fheads%2Fmain%2Fscreenshots%2Fscreen-logo.png">
    <img
      src="https://raw.githubusercontent.com/RookieEnough/Orion-Store/refs/heads/main/assets/orion-badge.png"
      height="54"
      alt="Get LendLog on Orion Store"
    />
  </a>
</p>

</div>

---

## Screenshots

<table>
  <tr>
    <td align="center"><img src="screenshots/screen-home.png" width="246" alt="Home Dashboard"/></td>
    <td align="center"><img src="screenshots/screen-records.png" width="240" alt="Transactions"/></td>
    <td align="center"><img src="screenshots/screen-people.png" width="260" alt="People Balances"/></td>
    <td align="center"><img src="screenshots/screen-analytics.png" width="254" alt="Analytics"/></td>
  </tr>
  <tr>
    <td align="center"><b>Home Dashboard</b><br/><sub>Live net balance &amp; quick actions</sub></td>
    <td align="center"><b>Transactions</b><br/><sub>Search, filter &amp; settle in one tap</sub></td>
    <td align="center"><b>People</b><br/><sub>Per-contact net balances</sub></td>
    <td align="center"><b>Analytics</b><br/><sub>Charts, ratios &amp; top balances</sub></td>
  </tr>
</table>

---

## Why LendLog?

- **Live Net Balance:** Instantly see total lent, total borrowed, pending receivable, pending payable, and your overall net balance.
- **Installments & Partial Repayments:** Log partial payments against any open record with automatic balance updates and auto-settlement when paid in full.
- **People Directory:** Search and filter contacts (*All*, *Owes You*, *You Owe*, *Settled*), view consolidated net balances, inspect full per-contact history, rename contacts, or settle/clear all records for a person.
- **Smart Filters & Overdue Alerts:** Search by name or note, filter by *All*, *Lent*, *Borrowed*, *Pending*, *Overdue*, or *Settled*, and jump straight to past-due loans from Home or Analytics.
- **Interactive Analytics:** Track settlement rate, Lent vs. Borrowed SVG donut breakdown, tappable 6-month overview chart, and clickable top debtors/creditors.
- **Due-Date Reminders:** Local 9:00 AM notifications for unsettled loans with due dates.
- **Multi-Currency & Custom Themes:** Supports INR (`₹`, `Rs.`), USD (`$`), EUR (`€`), GBP (`£`), AED, CAD, AUD, or any custom symbol, with Dark, Light, and System themes.
- **Portable Backups & CSV Export:** Export your full ledger to JSON or a spreadsheet-safe CSV statement and restore JSON backups on any device in seconds — no login required.
- **In-App Update Check:** Automatically notifies you when a new GitHub Release is published and takes you straight to the release page.

---

## Data Safety & Privacy

| Practice | Status |
| --- | --- |
| On-device storage only (`AsyncStorage`) | Yes — zero cloud sync |
| Analytics, ads, or third-party telemetry | None |
| Account or sign-up required | None |
| Open-source & auditable | MIT Licensed |

---

## Tech Stack

- **Framework:** [Expo](https://expo.dev) SDK 54 (React Native 0.81, New Architecture) &amp; [Expo Router](https://expo.github.io/router)
- **UI & Graphics:** `react-native-svg`, `react-native-reanimated`, `react-native-gesture-handler`, `@expo/vector-icons`, `@expo-google-fonts/inter`
- **Storage & Files:** `@react-native-async-storage/async-storage`, `expo-file-system`, `expo-document-picker`, `expo-sharing`, `expo-image-picker`
- **Testing:** Built-in Node.js test runner (`node --test`) &amp; strict TypeScript (`tsc --noEmit`)

---

## Project Structure

```text
app/
  (tabs)/
    _layout.tsx       # Bottom tab navigator
    index.tsx         # Home dashboard & update check
    records.tsx       # Transactions, search & filters
    people.tsx        # Per-person balances
    analytics.tsx     # Charts & settlement stats
    profile.tsx       # Profile, theme, currency & JSON backup/restore
  onboarding.tsx      # 6-step first-run setup wizard
components/           # Modals, cards, SVG donut & bar charts
context/              # StorageContext & ThemeContext
lib/                  # Pure ledger calculations, formatting & update check
tests/                # Unit tests for ledger, onboarding & update check
```

---

## Getting Started

### Prerequisites

- Node.js 22+ (or 24+)
- Android device or emulator (for native builds)

### Install & Verify

```bash
git clone https://github.com/kaixhdev/lendlog.git
cd lendlog
npm install
npm test
npm run typecheck
```

### Run & Build

```bash
# Start Expo dev server
npx expo start

# Build Android APK locally (requires Android SDK & NDK)
npx expo run:android

# Or build via EAS
eas build -p android --profile preview
```

---

## License

This project is licensed under the [MIT License](LICENSE).

---

<div align="center">
  <sub>Built by <b>Kailash</b> · <a href="http://t.me/mrdevil12">Telegram</a></sub>
</div>
