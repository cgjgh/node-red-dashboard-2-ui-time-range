import { describe, it, afterEach, vi } from 'vitest'
import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createWidgetHarness } from '@cgjgh/node-red-dashboard-2-test-kit/server'
import { assertValidD2Package } from '@cgjgh/node-red-dashboard-2-test-kit/bundle'
import registerNode from '../nodes/ui-time-range.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

const DEFAULT_CFG = {
    id: 'tr-node-1',
    group: 'group-1',
    label: 'Test Range',
    topic: 'timeRange',
    placement: 'group',
    stateScope: 'client',
    persistClientState: true,
    emitOnConnect: true,
    emitOnInput: false,
    defaultPreset: '1h',
    defaultRefresh: 0,
    timezone: 'UTC',
    allowTimezoneSwitch: true,
    weekStart: 1,
    maxRange: '',
    disallowFuture: true
}

function makeHarness (overrides = {}) {
    return createWidgetHarness(registerNode, 'ui-time-range', { ...DEFAULT_CFG, ...overrides })
}

afterEach(() => {
    vi.useRealTimers()
})

describe('ui-time-range server node: Per-Client mode', () => {
    it('honors emitOnConnect true/false and preserves _client.user metadata', () => {
        const h1 = makeHarness({ stateScope: 'client', emitOnConnect: true })
        const alice = h1.connectClient({ id: 'sock-A', user: { username: 'alice', role: 'operator' } })
        alice.action({ intent: 'init', mode: 'relative', preset: '1h', timezone: 'UTC', refreshInterval: 0 })

        assert.equal(h1.sent.length, 1)
        assert.equal(h1.sent[0].topic, 'timeRange')
        assert.equal(h1.sent[0].payload.trigger, 'init')
        assert.equal(h1.sent[0].payload.preset, '1h')
        assert.deepEqual(h1.sent[0]._client, { socketId: 'sock-A', user: { username: 'alice', role: 'operator' } })
        h1.close()

        const h2 = makeHarness({ stateScope: 'client', emitOnConnect: false })
        const bob = h2.connectClient({ id: 'sock-B' })
        bob.action({ intent: 'init', mode: 'relative', preset: '1h', timezone: 'UTC', refreshInterval: 0 })
        assert.equal(h2.sent.length, 0)
        h2.close()
    })

    it('isolates Client A and Client B selections and clamps only the violating socket', () => {
        const h = makeHarness({ stateScope: 'client', maxRange: '7d' })
        const alice = h.connectClient({ id: 'sock-A' })
        const bob = h.connectClient({ id: 'sock-B' })

        alice.action({ intent: 'user', mode: 'relative', preset: '1h', timezone: 'UTC', refreshInterval: 0 })
        bob.action({ intent: 'user', mode: 'relative', preset: '30d', timezone: 'UTC', refreshInterval: 0 })

        assert.equal(h.sent.length, 2)
        assert.equal(h.sent[0]._client.socketId, 'sock-A')
        assert.equal(h.sent[0].payload.preset, '1h')
        assert.equal(alice.received.length, 0)

        assert.equal(h.sent[1]._client.socketId, 'sock-B')
        assert.equal(h.sent[1].payload.durationMs, 7 * 86400 * 1000)
        assert.equal(bob.received.length, 1)
        assert.equal(bob.received[0].payload.payload._sync, true)
        assert.equal(bob.received[0].payload.payload.clamped, true)
        assert.deepEqual(bob.received[0].payload.payload.reasons, ['maxRange'])
        assert.equal(h.datastore.size, 0)
        h.close()
    })

    it('does not double-step when Per-Client sends applied step timestamps', () => {
        const h = makeHarness({ stateScope: 'client' })
        const alice = h.connectClient({ id: 'sock-A' })
        const start = Date.parse('2026-12-20T10:00:00.000Z')
        const end = Date.parse('2026-12-20T11:00:00.000Z')
        alice.action({
            intent: 'step',
            mode: 'absolute',
            preset: null,
            start,
            end,
            timezone: 'UTC',
            refreshInterval: 0,
            applied: true
        })
        assert.equal(h.sent.length, 1)
        assert.equal(h.sent[0].payload.trigger, 'step')
        assert.equal(h.sent[0].payload.start, start)
        assert.equal(h.sent[0].payload.end, end)
        assert.equal(h.sent[0].payload.live, false)
        h.close()
    })

    it('prevents input loops by default while allowing emitOnInput and explicit refresh', () => {
        const h = makeHarness({ stateScope: 'client', emitOnInput: false })
        h.input({ payload: '24h', _client: { socketId: 'sock-A' } })
        assert.equal(h.sent.length, 0)
        assert.equal(h.broadcasts.length, 1)
        assert.equal(h.broadcasts[0].payload.payload.resolved.preset, '24h')
        assert.equal(h.broadcasts[0].payload._client.socketId, 'sock-A')

        h.input({ payload: { action: 'refresh' }, _client: { socketId: 'sock-A' } })
        assert.equal(h.sent.length, 1)
        assert.equal(h.sent[0].payload.trigger, 'refresh')
        h.close()

        const hLoop = makeHarness({ stateScope: 'client', emitOnInput: true })
        hLoop.input({ payload: '6h' })
        assert.equal(hLoop.sent.length, 1)
        assert.equal(hLoop.sent[0].payload.trigger, 'input')
        assert.equal(hLoop.sent[0].payload.preset, '6h')
        hLoop.close()
    })
})

describe('ui-time-range server node: Shared mode & timers', () => {
    it('persists to datastore, broadcasts without _client, and restores on redeploy()', () => {
        const h1 = makeHarness({ stateScope: 'shared', defaultPreset: '1h', defaultRefresh: 0 })
        assert.equal(h1.datastore.get(h1.node.id).payload.state.preset, '1h')

        const alice = h1.connectClient({ id: 'sock-A' })
        alice.action({ intent: 'user', mode: 'relative', preset: '6h', timezone: 'UTC', refreshInterval: 0 })
        assert.equal(h1.sent.length, 1)
        assert.equal(h1.sent[0].payload.preset, '6h')
        assert.equal(h1.sent[0]._client, undefined)
        assert.equal(h1.broadcasts.at(-1).payload.payload.state.preset, '6h')

        const h2 = h1.redeploy({ defaultPreset: '1h' })
        assert.equal(h2.datastore.get(h2.node.id).payload.state.preset, '6h')
        h2.close()
    })

    it('runs single server refresh timer, pauses on step back, resumes on rolling preset, and clears on close', () => {
        vi.useFakeTimers()
        const h = makeHarness({ stateScope: 'shared', defaultPreset: '1h', defaultRefresh: 5000 })

        vi.advanceTimersByTime(5000)
        assert.equal(h.sent.length, 1)
        assert.equal(h.sent[0].payload.trigger, 'refresh')
        assert.equal(h.sent[0]._client, undefined)

        vi.advanceTimersByTime(5000)
        assert.equal(h.sent.length, 2)

        const alice = h.connectClient({ id: 'sock-A' })
        alice.action({ intent: 'step', direction: -1 })
        assert.equal(h.sent.length, 3)
        assert.equal(h.sent[2].payload.mode, 'absolute')
        assert.equal(h.sent[2].payload.live, false)

        vi.advanceTimersByTime(15000)
        assert.equal(h.sent.length, 3)

        alice.action({ intent: 'user', mode: 'relative', preset: '15m', refreshInterval: 5000 })
        assert.equal(h.sent.length, 4)
        assert.equal(h.sent[3].payload.live, true)

        vi.advanceTimersByTime(5000)
        assert.equal(h.sent.length, 5)
        assert.equal(h.sent[4].payload.trigger, 'refresh')

        h.close()
        vi.advanceTimersByTime(20000)
        assert.equal(h.sent.length, 5)
    })

    it('supports msg.enabled pause/resume and msg.ui_update overrides', () => {
        vi.useFakeTimers()
        const h = makeHarness({ stateScope: 'shared', defaultPreset: '1h', defaultRefresh: 5000 })

        h.input({ enabled: false })
        assert.equal(h.stateStore.get(h.node.id).enabled, false)

        const alice = h.connectClient({ id: 'sock-A' })
        alice.action({ intent: 'user', mode: 'relative', preset: '24h' })
        assert.equal(h.sent.length, 0)

        vi.advanceTimersByTime(10000)
        assert.equal(h.sent.length, 0)

        h.input({ enabled: true })
        vi.advanceTimersByTime(5000)
        assert.equal(h.sent.length, 1)

        h.input({
            ui_update: {
                label: 'Plant Overview',
                maxRange: '7d',
                placement: 'header',
                disallowFuture: false
            }
        })
        const st = h.stateStore.get(h.node.id)
        assert.equal(st.label, 'Plant Overview')
        assert.equal(st.maxRangeMs, 7 * 86400 * 1000)
        assert.equal(st.placement, 'header')
        assert.equal(st.disallowFuture, false)
        h.close()
    })

    it('warns and preserves state on malformed inputs', () => {
        const h = makeHarness({ stateScope: 'shared', defaultPreset: '1h' })
        h.input({ payload: 'not-a-preset' })
        assert.equal(h.warnings.length, 1)
        assert.equal(h.datastore.get(h.node.id).payload.state.preset, '1h')

        h.input({ payload: { start: 2000, end: 1000 } })
        assert.equal(h.warnings.length, 2)
        assert.equal(h.datastore.get(h.node.id).payload.state.preset, '1h')

        h.input({ ui_update: { timezone: 'Invalid/Zone' } })
        assert.equal(h.warnings.length, 3)
        h.close()
    })
})

describe('package & offline UMD bundle contract', () => {
    it('passes assertValidD2Package()', () => {
        const summary = assertValidD2Package(path.resolve(__dirname, '..'))
        assert.equal(summary.valid, true)
        assert.equal(summary.widgets[0].component, 'UITimeRange')
    })
})
