<p align="center">
  <img src="assets/app.png" width="96" height="96" alt="Sip App Icon" />
</p>

<h1 align="center">Sip</h1>

<p align="center">
  A Pomodoro timer that saves water reminders for your break. Start a focus session from your menu bar or system tray, then log a drink with one keystroke when the timer rings.
</p>

<p align="center">
  <b>Download Sip 1.3.0</b> ·
  <a href="https://github.com/Zhaoyikaiii/sip/releases/download/v1.3.0/Sip-1.3.0-macOS-arm64.zip">macOS (Apple Silicon) ZIP</a> ·
  <a href="https://github.com/Zhaoyikaiii/sip/releases/download/v1.3.0/Sip-1.3.0-Windows-x64.zip">Windows (x64) ZIP</a> ·
  <a href="https://github.com/Zhaoyikaiii/sip/releases/latest">Latest release</a>
</p>

<p align="center"><a href="#install">Installation instructions and Homebrew</a></p>

## One work session

| Start a Pomodoro | Log a drink | See the day together |
| :---: | :---: | :---: |
| <img src="docs/screenshots/focus-dark.png" width="235" alt="Focus timer at 25 minutes with hydration alerts silenced"> | <img src="docs/screenshots/today-dark.png" width="235" alt="Today's water intake and quick drink actions"> | <img src="docs/screenshots/history-dark.png" width="235" alt="Activity log with drinks and completed focus sessions"> |

Open **Focus** and press `Space` to start. Water reminders stay quiet while you work. When your break begins, open **Today** and press `A` to log a sip. **Log** shows your drinks alongside completed sessions.

<details>
<summary>Light theme, settings and Chinese interface</summary>

<p align="center">
  <img src="docs/screenshots/today-light.png" width="235" alt="Today in light mode" />
  &nbsp;&nbsp;
  <img src="docs/screenshots/settings-dark.png" width="235" alt="Reminder and focus timer settings" />
  &nbsp;&nbsp;
  <img src="docs/screenshots/today-zh-dark.png" width="235" alt="Today in Simplified Chinese" />
</p>

</details>

## Features

- **System Tray Flyout & Multi-Monitor Window Memory (macOS & Windows)**:
  - Compact `388 × 528` frameless flyout living in the macOS menu bar or Windows notification area. Left-click toggles the panel; right-click opens quick actions (`Take a sip`, `Log a cup`, live `Start/Pause/Resume Focus`, `Do Not Disturb`, `Quit`) and hover tooltips display live Focus countdown alongside hydration progress.
  - **Custom Global Shortcut**: Summon or hide Sip from any app (default `Alt+Shift+S` / `⌥⇧S`, customizable via keycap recorder in Settings with automatic OS conflict detection).
  - **Remember Window Position (Optional)**: Drag the header to place Sip on any screen — supports multi-monitor setups (including negative coordinates) and automatically falls back to the tray when an external display disconnects.
- **Raycast-Style Pomodoro Focus Timer**:
  - Dedicated **Focus** tab (`2` / `F`) powered by a background Go timer engine — keeps counting accurately when the flyout is hidden, fires native OS alerts on completion (clicking jumps straight to Focus), and persists completed sessions in SQLite for **Timer / Stats** tracking.
  - Keyboard-first controls: `Space` / `Enter` to start or pause, `S` to skip phase, `R` to reset, `B` for a quick short break, `L` to tag what you’re working on, `←` / `→` or `V` to switch between **Timer** and **Stats**.
  - **Smart Hydration Integration**: Automatically silences water reminders and popups during active focus sessions, then nudges you to grab a sip (`A`) when you transition into a break.
- **Unified Activity Heatmap & Vertical Timeline (Log)**:
  - **16-Week Activity Heatmap** + **7-Day Comparison Chart** combining hydration and focus streaks under `All` / `Water` / `Focus` filters (`←` / `→` to switch filter, `V` to toggle Heatmap / 7-Day view).
  - **Unified Today Timeline**: Displays today’s drinks and completed focus sessions chronologically along a single vertical timeline with color-coded icons and per-entry deletion.
- **Keyboard-First Hydration & Combo Logging**:
  - `A` — Take a sip (configurable sip size, default `50 ml`; tap repeatedly for a live `×1`, `×2`, `×3` combo animation)
  - `C` — Log a full cup · `H` — Log a half cup · `R` — Refill the cup
  - `D` — Toggle **Do Not Disturb** (1 hour / Resume) or start a quick meeting (`30 min` / `1 hour`)
  - `F` — Jump to **Focus** · `T` — Jump straight to **Memo** quick capture
  - `⌘Z` / `Ctrl+Z` — Undo the latest drink (plus a 5-second undo toast)
  - `1`–`5` or `⌥1`–`5` / `Alt+1`–`5` — Switch between **Today**, **Focus**, **Log**, **Memo**, and **Settings**
  - `↑` / `↓` / `PageUp` / `PageDown` — Scroll the current view · `⌘S` / `Ctrl+S` — Save changes in Settings
- **Zero-Mouse Memos & Meeting Schedule**:
  - Unified **Memo** tab with **Memos | Meetings** sub-tabs (`←` / `→` or `V` to switch):
    - Press `T` → type a memo → `Tab` / `←→` to pick a reminder (`15m`, `30m`, `1h`, exact time with automatic tomorrow rollover, or no alert) → `Enter` to save. Browse with `↑`/`↓`, `Space` to complete, `Delete` to remove.
    - Manage upcoming **Meetings** (`N` to quick-add) right alongside memos: configure a pre-meeting water nudge (`Off` / `15 min` / `30 min`) while staying completely silent during meetings.
- **Smart Workday Alerts, Cup Level & In-App Updates**:
  - Native OS notifications dynamically report **how much water is still left today** (e.g., `950 ml left today (3 cups)`), respecting workday/lunch windows, **Quiet after daily goal**, meetings, and active Focus sessions.
  - **Automatic Cup Level**: Starts full at your cup capacity, smoothly drains with every sip or cup logged, prompts for a one-tap refill (`R`) when empty, and restores water on undo.
  - **Grouped Accordion Settings**: Clean 6-group Settings menu (**Cup & Goal**, **Focus Timer**, **Work Hours**, **Reminders**, **Window & Shortcuts**, **Software Update**) with live at-a-glance summaries and built-in GitHub Releases self-updater.
- **i18n (English Default + Simplified Chinese)**: Instant switch between `EN` and `中文` in the header, synced across the UI, tray menu, hover tooltip, and native OS notifications.
- **Zero-CGO Local Persistence**: Uses [Ent](https://entgo.io/) + pure-Go [`modernc.org/sqlite`](https://pkg.go.dev/modernc.org/sqlite) stored at `os.UserConfigDir()/sip/sip.db` (WAL mode, automatic schema migration).

## Install

Sip is an open-source, community-signed app (not Apple-notarized / Authenticode-signed). Using the one-line installer or Homebrew avoids browser quarantine popups automatically.

### macOS (Apple Silicon)

**One-line install** (downloads latest release, verifies SHA-256, installs to `/Applications/Sip.app`, and clears quarantine):

```sh
curl -fsSL https://raw.githubusercontent.com/Zhaoyikaiii/sip/main/scripts/install.sh | sh
```

**Or via Homebrew:**

```sh
brew tap Zhaoyikaiii/sip https://github.com/Zhaoyikaiii/sip
brew install --cask --no-quarantine sip
```

### Windows (x64)

**One-line PowerShell install** (downloads latest release, verifies SHA-256, installs to `%LOCALAPPDATA%\Programs\Sip`, unblocks the binary, and creates a Start Menu shortcut):

```powershell
irm https://raw.githubusercontent.com/Zhaoyikaiii/sip/main/scripts/install.ps1 | iex
```

*(Uses the system Microsoft Edge WebView2 Runtime, pre-installed on Windows 11.)*

<details>
<summary>Manual ZIP download (GitHub Releases)</summary>

Download from [GitHub Releases](https://github.com/Zhaoyikaiii/sip/releases/latest):

- **macOS**: Unzip `Sip-*-macOS-arm64.zip`, move `Sip.app` to `/Applications`, and run once:
  ```sh
  xattr -dr com.apple.quarantine /Applications/Sip.app
  ```
  *(Or click **Done** on the Gatekeeper dialog, then open **System Settings → Privacy & Security → Open Anyway**.)*
- **Windows**: Unzip `Sip-*-Windows-x64.zip` and run `Sip.exe`. On first launch, click **More info → Run anyway** in Windows SmartScreen.

</details>

## Quick Start

Requires Go 1.26+, Node.js 24+, npm, [just](https://just.systems/), and [MyGo](https://mygo.run/) `v0.11.1`.

```sh
# 1. Install MyGo CLI & dependencies
just setup

# 2. Run the native desktop tray app in dev mode (with Vite HMR)
just dev

# Or preview the UI directly in a browser (http://127.0.0.1:5173)
just web
```

### Justfile Recipes

```sh
just help       # List all available recipes (or simply `just`)
just setup      # Install MyGo CLI and Go/frontend dependencies
just dev        # Run desktop tray app in dev mode (CGO_ENABLED=0 mygo dev)
just web        # Run standalone browser preview with sample data
just run        # Build and launch Sip directly (macOS Sip.app / Windows Sip.exe)
just test       # Run Go race tests and go vet
npm --prefix frontend test  # Check preview cup accounting and meeting scheduling
just generate   # Regenerate Ent client and MyGo TypeScript bindings
just build-web  # Typecheck and build frontend production bundle
just build      # Build desktop app for current OS (macOS arm64 / Windows amd64, 0 CGO)
just clean      # Remove build artifacts and frontend dist
```

## Architecture

| Path | Responsibility |
| --- | --- |
| `ent/schema/`, `ent/` | Ent schemas (`Setting`, `IntakeLog`, `FocusSession`, `Memo`, `Meeting`) and generated strongly-typed client |
| `internal/db/` | SQLite + Ent bootstrap, settings, intake, cup, focus, meeting & memo repositories, 16-week heatmap & 7-day snapshots |
| `internal/focus/` | Deterministic Pomodoro state machine (focus, short/long breaks, cycle progression) |
| `internal/reminder/` | Pure workday/lunch/meeting/focus/interval evaluation and sleep-resilient 15s ticker |
| `internal/service/` | `mygo.Bind` IPC service, serialized writes, exact-second focus scheduler, shortcut binding & reminder coordination |
| `internal/tray/` | Cross-platform tray icon, live focus countdown tooltip & menu, multi-monitor flyout, global shortcuts & notifications |
| `frontend/src/components/ui/` | `shadcn/ui` primitives (Radix Tabs, Switch, DropdownMenu, Separator, Button, Input, Kbd) |
| `frontend/src/components/` | Modular `layout/`, `today/`, `focus/`, `history/` (heatmap + unified timeline), `memo/` (memos + meetings), and grouped `settings/` views |
| `frontend/src/hooks/`, `store/` | TanStack Query optimistic mutations and Zustand UI state |
| `frontend/src/i18n/`, `lib/` | Typed `en` / `zh-CN` dictionaries, platform-aware shortcuts, formatters, validation, and optimistic projections |
| `assets/` | Embedded Raycast-inspired icons (`go generate ./assets` rebuilds PNG assets via Python 3) |
