# Changelog

All notable changes to `@cgjgh/node-red-dashboard-2-ui-time-range` are documented in this file.

## [0.2.3](https://github.com/cgjgh/node-red-dashboard-2-ui-time-range/compare/v0.2.2...v0.2.3) (2026-12-22)


### Bug Fixes

* align Node-RED palette color with FlowFuse Dashboard 2.0 conventions ([edcf5eb](https://github.com/cgjgh/node-red-dashboard-2-ui-time-range/commit/edcf5eb5bfc7412c1228a25d8336004238838899))

## [0.2.2](https://github.com/cgjgh/node-red-dashboard-2-ui-time-range/compare/v0.2.1...v0.2.2) (2026-12-22)


### Miscellaneous Chores

* publish updated README to npm ([6886541](https://github.com/cgjgh/node-red-dashboard-2-ui-time-range/commit/688654130a3ae0afdfc0648fc2c490e77ede5f69))

## [0.2.1](https://github.com/cgjgh/node-red-dashboard-2-ui-time-range/compare/v0.2.0...v0.2.1) (2026-12-22)


### Miscellaneous Chores

* publish README previews to npm ([f638d4c](https://github.com/cgjgh/node-red-dashboard-2-ui-time-range/commit/f638d4ca5a52169f568daffbfb72ff2c92ab3c3c))

## [0.2.0](https://github.com/cgjgh/node-red-dashboard-2-ui-time-range/compare/v0.1.0...v0.2.0) (2026-12-21)


### Features

* initial implementation of ui-time-range widget for Dashboard 2.0 ([a79ce2a](https://github.com/cgjgh/node-red-dashboard-2-ui-time-range/commit/a79ce2ae8ff8120c030abe77b84415919450c809))


### Bug Fixes

* inherit theme variables on teleported overlays and stack From/To inputs ([02af8db](https://github.com/cgjgh/node-red-dashboard-2-ui-time-range/commit/02af8dbc5306e23694533a1ba45a9d8f05d8a96f))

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
