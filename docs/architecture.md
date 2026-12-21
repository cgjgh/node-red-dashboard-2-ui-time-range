# Architecture

How `@cgjgh/node-red-dashboard-2-ui-time-range` achieves zero runtime dependencies, DST accuracy, offline air-gapped bundling, and clean multi-client isolation inside FlowFuse Dashboard 2.0.

---

## Component Topology

```text
lib/time-math.js                  Isomorphic pure-JS range, preset, DST/TZ & clamp engine
nodes/ui-time-range.js            Node-RED server node, validation, Shared datastore & timer
nodes/ui-time-range.html          Editor dialog (presets editableList, TZ, guardrails) & help
ui/index.js                       Vue entry point (exports UITimeRange)
ui/components/UITimeRange.vue     Toolbar host, Teleport (#app-bar-actions), socket bridge
ui/components/RangePopover.vue    Split popover (From/To + calendar + TZ | quick presets)
ui/components/MiniCalendar.vue    Zero-dep month grid with hover & 2-click range selection
ui/components/RefreshMenu.vue     Manual refresh + live/paused interval menu
ui/styles/theme.css               Vuetify 3 / Dashboard 2.0 CSS custom-property tokens
resources/ui-time-range.umd.js    Single offline UMD bundle (CSS injected, vue/vuex external)
```

---

## Isomorphic Time Engine (`lib/time-math.js`)

The same zero-dependency CommonJS module runs natively on the Node-RED server and compiles directly into the client `.umd.js` bundle (via `build.commonjsOptions.include` in `vite.config.mjs`), eliminating client/server drift.

### Preset Grammar
- **Rolling presets:** `<N><s|m|h|d|w>` (e.g. `5m`, `45m`, `6h`, `7d`, `2w`). Resolves `[now - durationMs, now]` with `mode: "relative"` and `isLiveEligible: true`.
- **Calendar presets:**
  - Open periods (`today`, `thisWeek`, `thisMonth`): resolve `[periodStartMidnight, now]` with `isLiveEligible: true`.
  - Closed periods (`yesterday`, `lastWeek`, `lastMonth`): resolve half-open `[startMidnight, nextPeriodMidnight)` with `isLiveEligible: false` so live refresh pauses automatically.

### 2-Pass DST-Safe IANA Resolution
Instead of pulling in Moment.js or Luxon, `zonedWallTimeToUtcMs()` uses `Intl.DateTimeFormat` with `hourCycle: 'h23'` (plus a defensive `hour === 24 → 0` normalization) and converges the UTC offset in 2–3 passes:
1. Compute initial offset at the nominal UTC wall time.
2. Adjust by that offset and re-sample the offset at the adjusted instant.
3. Re-check once more to stabilize spring-forward transition gaps.

Calendar arithmetic adds/subtracts calendar days via `Date.UTC(year, month - 1, day + delta)`—never `± 86400000ms`—so:
- Spring-forward days resolve to exact **23 hours** (e.g. `America/Chicago` 2026-03-08: `-06:00` → `-05:00`).
- Fall-back days resolve to exact **25 hours** (e.g. `America/Chicago` 2026-11-01: `-05:00` → `-06:00`).
- Half-hour and 45-minute zones (e.g. `Asia/Kolkata` `+05:30`) resolve exact midnights and offset strings.

---

## State & Timer Ownership

```mermaid
flowchart LR
    subgraph Client["Browser (UITimeRange.vue)"]
        UI["Toolbar / Popover / RefreshMenu"]
        LS["localStorage (Per-Client)"]
        CT["Client setInterval (Per-Client)"]
    end

    subgraph Server["Node-RED (ui-time-range.js)"]
        TM["lib/time-math.js"]
        DS["Dashboard 2.0 Datastore (Shared)"]
        ST["Single Server setInterval (Shared)"]
    end

    FLOW["Downstream Flow"]

    UI -->|"widget-action"| TM
    CT -->|"widget-action (refresh)"| TM
    LS -.->|"restore on mount"| UI
    TM -->|"Per-Client (+ msg._client)"| FLOW
    TM -->|"Shared: save & broadcast"| DS
    DS -->|"msg-input sync"| UI
    ST -->|"Shared refresh tick"| TM
    TM -->|"Shared (no _client)"| FLOW
```

- **Per-Client (default):** Browser restores `localStorage` (`nrdb2-time-range:<id>`) if enabled, runs its own `setInterval` (paused on absolute ranges, `msg.enabled: false`, or socket disconnect), and tags step results with `applied: true` so the server validates without double-stepping.
- **Shared:** Server owns canonical state in `base.stores.data` (survives browser reloads and redeploys) and manages a single `setInterval` unconditionally cleared on `node.on('close')`.

### Validation & Guardrails
- Minimum refresh interval floor: `1000ms` (`0` = Off).
- Invalid timestamps, unknown preset keys, or invalid IANA names trigger `node.warn(...)` and leave the last valid state intact.
- `start > end` disables Apply in `RangePopover` and is rejected server-side.
- Ranges exceeding `maxRange` clamp `start = end - maxRangeMs` and send a `_sync` notice only to the requesting socket in Per-Client mode (or broadcast in Shared mode).

---

## Teleport & Theme Design

- **Popover & menu overlays:** Mount via `<Teleport to="body">` with viewport-clamped `position: fixed` coordinates so `ui-group` `overflow: hidden` never clips the calendar or refresh dropdown.
- **Header Bar placement:** Probes `#app-bar-actions` after `mounted`/`nextTick` (plus one `requestAnimationFrame` retry). Teleports when present and collapses the empty group wrapper; falls back cleanly to standard in-group rendering if absent.
- **Responsive layout:** Below `640px`, `RangePopover` stacks vertically (calendar & inputs above quick presets) with enlarged touch targets.
- **Theme parity:** `ui/styles/theme.css` references Vuetify 3 RGB-triplet CSS variables (`--v-theme-surface`, `--v-theme-background`, `--v-theme-on-surface`, `--v-theme-primary`, `--v-theme-on-primary`, `--v-theme-error`, `--v-theme-warning`, `--v-theme-success`, `--v-border-color`, `--v-border-opacity`), adapting automatically to **Light, Dark, Dracula, Nord, and Sepia**.
