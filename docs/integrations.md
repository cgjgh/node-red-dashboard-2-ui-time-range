# Integrations & Recipes

Copy-paste Node-RED Function recipes for wiring `@cgjgh/node-red-dashboard-2-ui-time-range` to time-series databases, sibling `@cgjgh` Dashboard 2.0 widgets, and programmatic controls.

> **Multi-user tip:** In **Per-Client** mode (default), always pass `msg._client` through your Function and database nodes so each browser only receives its own query results.

---

## 1. PostgreSQL / TimescaleDB

Use parameterized queries (`$1`, `$2`) with `startISO` and `endISO`:

```js
const r = msg.payload
if (!r || !r.startISO || !r.endISO) return null

return {
    topic: msg.topic,
    _client: msg._client,
    query: `
        SELECT time_bucket('1 minute', ts) AS bucket,
               avg(value) AS avg_value
        FROM telemetry
        WHERE ts >= $1 AND ts < $2
        GROUP BY bucket
        ORDER BY bucket ASC;
    `,
    params: [r.startISO, r.endISO]
}
```

> Use half-open bounds (`ts >= start AND ts < end`) so calendar presets like `yesterday` (`00:00` → next day `00:00`) never double-count midnight rows.

---

## 2. InfluxDB v2 (Flux)

```js
const r = msg.payload
if (!r || !r.startISO || !r.endISO) return null

return {
    topic: msg.topic,
    _client: msg._client,
    payload: `
from(bucket: "sensors")
  |> range(start: ${r.startISO}, stop: ${r.endISO})
  |> filter(fn: (r) => r._measurement == "temperature")
  |> aggregateWindow(every: 1m, fn: mean, createEmpty: false)
  |> yield(name: "mean")
`.trim()
}
```

---

## 3. `@cgjgh/node-red-dashboard-2-ui-state-timeline`

Feed historical state transitions queried between `r.start` and `r.end` (epoch ms) into `ui-state-timeline`, preserving `msg._client`:

```js
// Assuming msg.payload from your DB node is an array of { ts, state } rows
// and you stashed the range on msg.timeRange before the DB query:
return {
    _client: msg._client,
    payload: msg.payload.map((row) => ({
        timestamp: new Date(row.ts).getTime(),
        state: row.state
    }))
}
```

---

## 4. Core `ui-chart` (Replace Series on Range Change)

Clear the previous window and plot the new series without mixing clients:

```js
// Wire: ui-time-range -> DB query -> this Function -> ui-chart
const rows = Array.isArray(msg.payload) ? msg.payload : []
return {
    _client: msg._client,
    action: 'replace',
    payload: rows.map((row) => ({
        x: new Date(row.bucket).getTime(),
        y: Number(row.avg_value)
    }))
}
```

---

## 5. `ui-map` & `ui-media` Replay

- **GPS Track Replay (`ui-map`):** Query positions `WHERE ts >= $1 AND ts < $2 ORDER BY ts ASC` using `startISO`/`endISO` (or epoch `start`/`end`) to draw historical polylines and timestamps for the selected window.
- **Snapshot / Event Review (`ui-media`):** Query camera snapshots or AI inspection events whose timestamp falls within `[start, end]`; pair with `disallowFuture: true` and `maxRange: "7d"` to keep gallery payloads fast.

---

## 6. Operator Audit with `authentik-auth`

In **Per-Client** mode, `ui-time-range` preserves every field on `msg._client` (including `msg._client.user` injected by `@cgjgh/node-red-dashboard-2-authentik-auth`):

```js
const r = msg.payload
const user = msg._client?.user?.username || 'anonymous'
node.log(`[time-range] ${user} selected "${r.label}" (${r.startLocal} -> ${r.endLocal}) [${r.trigger}]`)
return msg
```

---

## 7. Programmatic Control Recipes

All control updates leave downstream flows quiet by default (`emitOnInput: false`) to prevent feedback loops. Explicit `{ action: "refresh" }` always emits.

### Preset shorthand
```js
return { payload: '24h' }
// Also works with calendar keys: 'today', 'yesterday', 'thisWeek', 'lastWeek', 'thisMonth', 'lastMonth'
```

### Force a refresh (e.g. from a button or MQTT event)
```js
return { payload: { action: 'refresh' } }
```

### Step backward / forward
```js
return { payload: { action: 'stepBack' } }
// or
return { payload: { action: 'stepForward' } }
```

### Target a single client in Per-Client mode
```js
return {
    _client: { socketId: targetSocketId },
    payload: { preset: '6h', refreshInterval: 10000, timezone: 'UTC' }
}
```

### Disable controls & pause auto-refresh
```js
return { enabled: false }
// Re-enable later:
return { enabled: true }
```

### Dynamic runtime configuration (`msg.ui_update`)
```js
return {
    ui_update: {
        label: 'Line 2',
        maxRange: '7d',
        disallowFuture: true,
        placement: 'header',
        timezone: 'America/Chicago',
        presets: [
            { key: '15m', label: 'Last 15 min' },
            { key: '1h', label: 'Last hour' },
            { key: 'today', label: 'Current shift' }
        ]
    }
}
```
