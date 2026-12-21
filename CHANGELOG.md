# Changelog

All notable changes to `@cgjgh/node-red-dashboard-2-ui-time-range` are documented in this file.

## [0.1.0] - 2026-12-21

### Added
- Grafana-style toolbar, split absolute/preset popover, zero-dep `MiniCalendar`, and auto-refresh `RefreshMenu`.
- Isomorphic zero-dependency `lib/time-math.js` engine supporting rolling `<N><s|m|h|d|w>` presets, calendar presets (`today`, `yesterday`, `thisWeek`, `lastWeek`, `thisMonth`, `lastMonth`), 2-pass `Intl.DateTimeFormat` DST/IANA resolution, stepping with auto-pause, `maxRange`, `disallowFuture`, and `1000ms` refresh floor.
- Per-Client (`msg._client` + optional `localStorage`) and Shared (server datastore + single refresh timer) modes.
- Dual placement: standard In-Group and Header Bar (`<Teleport to="#app-bar-actions">`) with graceful in-group fallback.
- Full `msg.enabled`, `msg.ui_update`, and anti-loop `emitOnInput: false` defaults (explicit `{ action: "refresh" }` always emits).
- Offline single-file UMD build (`resources/ui-time-range.umd.js`, CSS injected, `vue`/`vuex` externalized, zero CDN calls).
- Node-RED editor form with editable presets list, timezone selector, and sidebar help + `examples/demo-flow.json`.
- Adopted `@cgjgh/node-red-dashboard-2-test-kit` with Vitest (30/30 tests across math, server harness, bundle contract, and Vue SFC components), `d2-workbench`, `d2-dev`, and Playwright E2E spec.
- Added integration recipes (`docs/integrations.md`) and architecture guide (`docs/architecture.md`).

### Fixed
- Prevented Per-Client double-step when client sends pre-stepped absolute timestamps (`applied: true`).
- Included `lib/time-math.js` in Vite's `build.commonjsOptions.include` for clean UMD bundling.
