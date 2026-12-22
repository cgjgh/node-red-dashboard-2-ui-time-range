# @cgjgh/node-red-dashboard-2-ui-time-range

[![npm version](https://img.shields.io/npm/v/%40cgjgh%2Fnode-red-dashboard-2-ui-time-range)](https://www.npmjs.com/package/@cgjgh/node-red-dashboard-2-ui-time-range)
[![CI](https://github.com/cgjgh/node-red-dashboard-2-ui-time-range/actions/workflows/ci.yml/badge.svg)](https://github.com/cgjgh/node-red-dashboard-2-ui-time-range/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Dashboard 2.0](https://img.shields.io/badge/FlowFuse-Dashboard%202.0-4F46E5)](https://dashboard.flowfuse.com/)

A Grafana-style time range selector and auto-refresh toolbar widget for **FlowFuse Dashboard 2.0** (`@flowfuse/node-red-dashboard`).

Designed to drive time-series dashboards—`ui-state-timeline`, core `ui-chart`, `ui-map`, `ui-media`, InfluxDB, TimescaleDB, and SQL queries—with zero external runtime dependencies and 100% offline/air-gapped bundling.

![ui-time-range dark theme split popover preview](https://raw.githubusercontent.com/cgjgh/node-red-dashboard-2-ui-time-range/main/assets/preview-dark.png)

## Previews

### Header Bar Mode (Light Theme)

Teleported directly into Dashboard 2.0's `#app-bar-actions` slot with the auto-refresh interval menu open:

![ui-time-range header bar light theme preview](https://raw.githubusercontent.com/cgjgh/node-red-dashboard-2-ui-time-range/main/assets/preview-header-light.png)

### Node & Flow Overview

![ui-time-range Node-RED flow overview](https://raw.githubusercontent.com/cgjgh/node-red-dashboard-2-ui-time-range/main/assets/node-flow.png)

## Features

- **Grafana-style toolbar & split popover:** Quick rolling presets (`5m`, `15m`, `1h`, `6h`, `24h`, `7d`, `30d`, custom `<N><s|m|h|d|w>`) and calendar-aligned presets (`Today`, `Yesterday`, `This week`, `Last week`, `This month`, `Last month`) alongside a dual date/time picker and interactive range-highlighting calendar.
- **Step navigation (`«` / `»`):** Shifts the window backward/forward by its current duration and automatically converts relative windows into paused absolute ranges (matching Grafana behavior).
- **Auto-refresh / live ticker:** Configurable interval menu (`Off`, `5s`, `10s`, `30s`, `1m`, `5m`, minimum `1000ms` floor) with pulsing live indicator and manual refresh button. Auto-pauses when viewing absolute historical ranges or closed calendar presets (`yesterday`, `lastWeek`, `lastMonth`).
- **Per-Client (default) or Shared state:**
  - **Per-Client:** Each browser maintains its own selection (optionally persisted via `localStorage`) and emits messages tagged with `msg._client` (preserving `user` metadata from auth plugins such as [NR Connect](https://nr-connect.com/) or `authentik-auth`).
  - **Shared:** Canonical state lives in Dashboard 2.0's server-side datastore and runs a single server-side refresh timer synced to all connected browsers.
- **Dual placement:** Renders as a standard **In-Group** widget or teleports cleanly into Dashboard 2.0's top app bar (`#app-bar-actions`) in **Header Bar** mode (with automatic fallback to in-group if the target element is missing).
- **DST-safe timezone support:** Browser Local (default), `UTC`, or any explicit IANA timezone name (e.g. `America/Chicago`, `Europe/London`, `Asia/Kolkata`), using 2-pass `Intl.DateTimeFormat` offset convergence so 23-hour spring-forward and 25-hour fall-back days resolve accurately with zero external libraries.
- **Theme-native & offline:** All styles inject directly into `resources/ui-time-range.umd.js` using Vuetify 3 / Dashboard 2.0 CSS custom properties—adapting automatically to Light, Dark, Dracula, Nord, and Sepia themes with zero CDN calls.

## Installation

From your Node-RED user directory (usually `~/.node-red`):

```bash
npm install @cgjgh/node-red-dashboard-2-ui-time-range
```

Or install via Node-RED's **Menu → Manage Palette → Install**.

## Node Configuration

| Property | Default | Description |
| :--- | :--- | :--- |
| **Group** | *(required)* | Parent `ui-group` node. |
| **Label** | `""` | Optional toolbar prefix and `aria-label`. |
| **Topic** | `""` | Optional `msg.topic` attached to outgoing messages. |
| **Placement** | `group` | `group` (in-group toolbar) or `header` (teleport to `#app-bar-actions`). |
| **State Scope** | `client` | `client` (Per-Client via `msg._client`) or `shared` (datastore + single server timer). |
| **Persist client state** | `true` | Restores Per-Client selection from `localStorage` (`nrdb2-time-range:<id>`). |
| **Emit on connect** | `true` | Immediately emits `trigger: "init"` when a client opens/refreshes the page. |
| **Emit on input** | `false` | Controls whether incoming `msg.payload` state changes re-emit downstream (`{ action: "refresh" }` always emits). |
| **Default Range** | `1h` | Initial preset when no saved state exists. |
| **Default Refresh** | `0` (Off) | Initial refresh interval in ms (`>= 1000` when active). |
| **Intervals (ms)** | `0, 5000, 10000, 30000, 60000, 300000` | Comma-separated intervals or durations shown in the refresh menu. |
| **Timezone** | `local` | `local` (browser local), `UTC`, or an explicit IANA zone. |
| **Allow TZ switch** | `true` | Shows the timezone selector inside the popover. |
| **Week Starts** | `1` (Monday) | `1` (Monday) or `0` (Sunday) for week presets and calendar headers. |
| **Max Range** | `""` (unlimited) | Optional maximum span (e.g. `30d`, `90d`) enforced client- and server-side. |
| **Disallow Future** | `true` | Prevents picking or stepping past `now`. |
| **Quick Presets** | Grafana defaults | Editable list of `{ key, label }` entries. |

## Output Message (`msg.payload`)

```json
{
  "start": 1766334000000,
  "end": 1766337600000,
  "startISO": "2026-12-21T16:00:00.000Z",
  "endISO": "2026-12-21T17:00:00.000Z",
  "startLocal": "2026-12-21T10:00:00-06:00",
  "endLocal": "2026-12-21T11:00:00-06:00",
  "durationMs": 3600000,
  "mode": "relative",
  "preset": "1h",
  "label": "Last 1 hour",
  "timezone": "America/Chicago",
  "offset": "-06:00",
  "refreshInterval": 10000,
  "live": true,
  "trigger": "user"
}
```

`trigger` is one of `"init" | "user" | "step" | "refresh" | "input"`.

## Input Messages

- **Preset shorthand:** `msg.payload = "24h"` or `"today"`.
- **Control object:**
  ```json
  {
    "preset": "6h",
    "start": 1766334000000,
    "end": 1766337600000,
    "refreshInterval": 30000,
    "timezone": "UTC",
    "action": "refresh"
  }
  ```
  Supported `action` values: `"refresh"`, `"stepBack"`, `"stepForward"`.
- **`msg.enabled`:** Boolean. Disables toolbar controls and pauses active auto-refresh when `false`.
- **`msg.ui_update`:** Dynamically overrides `label`, `presets`, `refreshIntervals`, `timezone`, `maxRange`, `disallowFuture`, or `placement`.

> Incoming `msg.payload` updates do not re-emit downstream unless **Emit on input** is enabled, preventing accidental feedback loops. Explicit `{ action: "refresh" }` always emits.

## Documentation

- [Integrations & Recipes](docs/integrations.md) — PostgreSQL/TimescaleDB, InfluxDB Flux, `ui-state-timeline`, `ui-chart`, `ui-map`, `ui-media`, `authentik-auth`, and programmatic control examples
- [Architecture](docs/architecture.md) — isomorphic `time-math.js`, 2-pass DST math, Per-Client vs. Shared ownership, `<Teleport>` fallback, and Vuetify theme tokens
- [Changelog](CHANGELOG.md) — release history

## Development

Uses [`@cgjgh/node-red-dashboard-2-test-kit`](https://github.com/cgjgh/node-red-dashboard-2-test-kit) for unit, server, bundle, Vue component, workbench, and E2E workflows:

```bash
npm install
npm run build         # Builds offline resources/ui-time-range.umd.js
npm test              # Runs Vitest (time-math, server harness, bundle contract, Vue components)
npm run workbench     # Opens Vite HMR 5-theme UI sandbox (d2-workbench)
npm run dev:nodered   # Boots isolated local Node-RED (pass -- --docker for Docker backend)
npm run test:e2e      # Runs Playwright E2E tests (requires @playwright/test + node-red)
```

An importable sample flow is provided at `examples/demo-flow.json`.

## Manual Verification Checklist

- [ ] **Header Bar mode:** Set Placement to `header` and verify toolbar teleports into `#app-bar-actions` with zero leftover group height; verify graceful fallback to in-group rendering if `#app-bar-actions` is removed.
- [ ] **Responsive layout:** Resize viewport below `640px` and confirm the popover stacks vertically without horizontal overflow and remains touch-friendly.
- [ ] **Per-Client persistence:** Select a range & refresh interval in Per-Client mode, reload the page, and confirm restoration from `localStorage`.
- [ ] **Built-in themes:** Verify legibility, border contrast, active/hover states, and native date/time inputs across **Light, Dark, Dracula, Nord, and Sepia**.

## Remote Access & Auth for Dashboard 2.0

All features in this widget work 100% standalone and offline. If you need secure remote access to your self-hosted Node-RED Editor and Dashboard 2.0 without port forwarding or `settings.js` edits—plus per-page RBAC and `msg._client.user` identity—check out **[NR Connect](https://nr-connect.com/)** (`@nr-connect/node-red`), a zero-config companion plugin I built.

## More Dashboard 2.0 Nodes

- **[ui-map](https://github.com/cgjgh/node-red-dashboard-2-ui-map)** — Native interactive Leaflet map with tracks, geofences, and heatmaps
- **[ui-media](https://github.com/cgjgh/node-red-dashboard-2-ui-media)** — Image, MJPEG, video, gallery/carousel, and AI/CV overlay viewer
- **[ui-svg](https://github.com/cgjgh/node-red-dashboard-2-ui-svg)** — Two-way interactive SVG & floorplan widget with declarative bindings
- **[ui-scheduler](https://github.com/cgjgh/node-red-dashboard-2-ui-scheduler)** — Multi-language Dashboard 2.0 schedule & solar/cron builder
- **[ui-state-timeline](https://github.com/cgjgh/node-red-dashboard-2-ui-state-timeline)** — State history timeline visualization
- **[ui-slide-confirm](https://github.com/cgjgh/node-red-dashboard-2-ui-slide-confirm)** — Slide-to-confirm safety control

## Support

If you find this node useful, supporting my Node-RED Dashboard 2.0 development helps fund new widgets, features, and maintenance:

[![Buy Me A Coffee](https://cdn.buymeacoffee.com/buttons/v2/arial-blue.png)](https://www.buymeacoffee.com/cgjgh)

## License

Apache-2.0
