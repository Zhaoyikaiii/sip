# Sip

A minimal, Raycast-inspired desktop tray hydration tracker for workdays — built with **MyGo** (0 CGO), **Ent + SQLite**, and **React + shadcn/ui (Radix UI) + Zustand + TanStack Query**.

## Features

- **System Tray Flyout (macOS & Windows)**: Lives quietly in the macOS menu bar or Windows notification area (`388 × 528` frameless flyout). Left-click toggles the panel; right-click opens quick actions (`Log a cup`, `Pause/Resume today's reminders`, `Quit`).
- **One-Tap & Keyboard-First Logging**:
  - `Enter` — **Done** (log a full cup and reset the reminder timer)
  - `H` — Log a half cup
  - `⌘Z` / `Ctrl+Z` — Undo the latest drink (plus a 5-second undo toast)
  - `1` / `2` / `3` — Switch between **Today**, **History**, and **Settings**
  - `⌘S` / `Ctrl+S` — Save changes in Settings
- **Workday-Aware Reminders**: Only reminds during configured workdays and work hours (default `09:30–18:30`, Mon–Fri, every `40 min`, optional lunch quiet window `12:00–13:30`). Drinking automatically resets the countdown.
- **7-Day History & Today's Timeline**: Compact 7-day intake bar chart with effective-dated daily goals and a single-line timeline with per-entry deletion.
- **i18n (English Default + Simplified Chinese)**: Instant switch between `EN` and `中文` in the header, synced across the UI, tray menu, hover tooltip, and native OS notifications.
- **Zero-CGO Local Persistence**: Uses [Ent](https://entgo.io/) + pure-Go [`modernc.org/sqlite`](https://pkg.go.dev/modernc.org/sqlite) stored at `os.UserConfigDir()/sip/sip.db` (WAL mode, automatic schema migration).

## Quick Start

Requires Go 1.26+, Node.js 24+, npm, and [MyGo](https://mygo.run/) `v0.11.1` (macOS uses WKWebView; Windows uses WebView2).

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
| `assets/` | Embedded droplet icons (`go generate ./assets` rebuilds PNG assets via Python 3) |
