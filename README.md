<p align="center">
  <img src="assets/app.png" width="96" height="96" alt="Sip App Icon" />
</p>

<h1 align="center">Sip</h1>

<p align="center">
  A minimal, Raycast-inspired workday hydration desktop tray app for macOS &amp; Windows.<br />
  Built with <b>MyGo (0 CGO)</b>, <b>Ent + SQLite</b>, and <b>React + shadcn/ui + Zustand + TanStack Query</b>.
</p>

<p align="center">
  <a href="https://github.com/Zhaoyikaiii/sip/releases/latest"><img src="https://img.shields.io/github/v/release/Zhaoyikaiii/sip?style=flat-square&color=e11d48" alt="Latest Release" /></a>
  <img src="https://img.shields.io/badge/platform-macOS%20%7C%20Windows-18181b?style=flat-square" alt="Platform" />
  <img src="https://img.shields.io/badge/Go-0%20CGO-18181b?style=flat-square" alt="Go 0 CGO" />
  <img src="https://img.shields.io/badge/ORM-Ent%20%2B%20SQLite-18181b?style=flat-square" alt="Ent + SQLite" />
</p>

---

## Screenshots

<p align="center">
  <img src="docs/screenshots/today-dark.png" width="235" alt="Today — Dark Mode" />
  &nbsp;&nbsp;
  <img src="docs/screenshots/today-light.png" width="235" alt="Today — Light Mode" />
  &nbsp;&nbsp;
  <img src="docs/screenshots/history-dark.png" width="235" alt="History — 7-Day Chart & Timeline" />
</p>

<p align="center">
  <img src="docs/screenshots/settings-dark.png" width="235" alt="Settings — Minimal Configuration" />
  &nbsp;&nbsp;
  <img src="docs/screenshots/today-zh-dark.png" width="235" alt="Chinese i18n — Dark Mode" />
</p>

## Features

- **System Tray Flyout (macOS & Windows)**: Compact `388 × 528` frameless flyout living in the macOS menu bar or Windows notification area. Left-click toggles the panel; right-click opens quick actions (`Log a cup`, `Pause/Resume today's reminders`, `Quit`).
- **One-Tap & Keyboard-First Logging**:
  - `Enter` — **Done** (log a full cup and reset the reminder countdown)
  - `H` — Log a half cup
  - `D` — Toggle **Do Not Disturb** (1 hour / Resume) or pick `30 min` / `1 hour` / `2 hours` / `Rest of today`
  - `⌘Z` / `Ctrl+Z` — Undo the latest drink (plus a 5-second undo toast)
  - `1` / `2` / `3` — Switch between **Today**, **History**, and **Settings**
  - `⌘S` / `Ctrl+S` — Save changes in Settings
- **Smart Workday Alerts & Do Not Disturb**:
  - Native OS notifications dynamically report **how much water is still left today** (e.g., `950 ml left today (3 cups)`).
  - Flexible reminder intervals (`30 / 40 / 45 / 60 min` presets or custom `5–240 min`), workday & lunch quiet windows, **Quiet after daily goal**, and one-click **Test alert**.
  - Persistent timed **Do Not Disturb** (`30 min`, `1 hour`, `2 hours`, or `Rest of today`) from both the main panel and tray right-click menu.
- **7-Day History & Today's Timeline**: Compact 7-day intake bar chart with effective-dated daily goals and a single-line timeline with per-entry deletion.
- **i18n (English Default + Simplified Chinese)**: Instant switch between `EN` and `中文` in the header, synced across the UI, tray menu, hover tooltip, and native OS notifications.
- **Zero-CGO Local Persistence**: Uses [Ent](https://entgo.io/) + pure-Go [`modernc.org/sqlite`](https://pkg.go.dev/modernc.org/sqlite) stored at `os.UserConfigDir()/sip/sip.db` (WAL mode, automatic schema migration).

## Download

Grab the latest prebuilt binaries from [GitHub Releases](https://github.com/Zhaoyikaiii/sip/releases/latest):

- **macOS (Apple Silicon)**: `Sip-*-macOS-arm64.zip` — unzip and open `Sip.app` *(if Gatekeeper prompts on first launch, right-click → Open or run `xattr -dr com.apple.quarantine Sip.app`)*.
- **Windows (x64)**: `Sip-*-Windows-x64.zip` — unzip and run `Sip.exe` *(uses system WebView2 Runtime, pre-installed on Windows 11)*.

## Quick Start

Requires Go 1.26+, Node.js 24+, npm, and [MyGo](https://mygo.run/) `v0.11.1`.

```sh
# 1. Install MyGo CLI & dependencies
make setup

# 2. Run the native desktop tray app in dev mode (with Vite HMR)
make dev

# Or preview the UI directly in a browser (http://127.0.0.1:5173)
make web
```

### Makefile Targets

```sh
make help       # List all available targets
make setup      # Install MyGo CLI and Go/frontend dependencies
make dev        # Run desktop tray app in dev mode (CGO_ENABLED=0 mygo dev)
make web        # Run standalone browser preview with sample data
make run        # Build and open macOS Sip.app
make test       # Run Go race tests and go vet
make generate   # Regenerate Ent client and MyGo TypeScript bindings
make build      # Cross-build macOS (arm64) & Windows (amd64) with CGO_ENABLED=0
make build-mac  # Build macOS (arm64) Sip.app
make build-win  # Cross-build Windows (amd64) Sip.exe (0 CGO)
make clean      # Remove build artifacts and frontend dist
```

## Architecture

| Path | Responsibility |
| --- | --- |
| `ent/schema/`, `ent/` | Ent schemas (`Setting`, `IntakeLog`) and generated strongly-typed client |
| `internal/db/` | SQLite + Ent bootstrap, settings & intake repositories, 7-day local-day snapshots |
| `internal/reminder/` | Pure workday/lunch/interval evaluation and sleep-resilient 15s ticker |
| `internal/service/` | `mygo.Bind` IPC service, serialized writes, and reminder coordination |
| `internal/tray/` | Cross-platform tray icon, flyout lifecycle, localized menus & notifications |
| `frontend/src/components/ui/` | `shadcn/ui` primitives (Radix Tabs, Switch, DropdownMenu, Separator, Button, Input, Kbd) |
| `frontend/src/components/` | Modular `layout/`, `today/`, `history/`, and `settings/` views |
| `frontend/src/hooks/`, `store/` | TanStack Query optimistic mutations and Zustand UI state |
| `frontend/src/i18n/`, `lib/` | Typed `en` / `zh-CN` dictionaries, formatters, validation, and optimistic projections |
| `assets/` | Embedded Raycast-inspired icons (`go generate ./assets` rebuilds PNG assets via Python 3) |
