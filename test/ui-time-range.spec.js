'use strict'

const { describe, it } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const EventEmitter = require('node:events')

const registerNode = require('../nodes/ui-time-range.js')

function createHarness (configOverrides = {}, initialDatastore = new Map()) {
    const datastore = initialDatastore
    const stateStore = new Map()
    const baseEmitted = []
    const registered = {}

    const base = {
        stores: {
            data: {
                get: (id) => datastore.get(id),
                save: (_base, node, msg) => datastore.set(node.id, msg)
            },
            state: {
                set: (_base, node, _msg, key, value) => {
                    const prev = stateStore.get(node.id) || {}
                    prev[key] = value
                    stateStore.set(node.id, prev)
                },
                get: (id) => stateStore.get(id)
            }
        },
        emit: (event, payload) => {
            baseEmitted.push({ event, payload })
        }
    }

    const group = {
        getBase: () => base,
        register: (node, config, evts) => {
            registered.node = node
            registered.config = config
            registered.evts = evts
        }
    }

    const sent = []
    const warnings = []
    const errors = []

    const RED = {
        nodes: {
            createNode: (instance, cfg) => {
                const emitter = new EventEmitter()
                instance.id = cfg.id || 'tr-node-1'
                instance.on = emitter.on.bind(emitter)
                instance.emit = emitter.emit.bind(emitter)
                instance.send = (msg) => sent.push(msg)
                instance.warn = (msg) => warnings.push(msg)
                instance.error = (msg) => errors.push(msg)
            },
            getNode: (id) => (id === 'group-1' ? group : null),
            registerType: (name, ctor) => {
                registered.typeName = name
                registered.ctor = ctor
            }
        }
    }

    registerNode(RED)

    const nodeConfig = {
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
        disallowFuture: true,
        ...configOverrides
    }

    const instance = {}
    registered.ctor.call(instance, nodeConfig)

    const makeConn = (id, user) => {
        const emitted = []
        return {
            id,
            user,
            emitted,
            emit: (event, payload) => emitted.push({ event, payload })
        }
    }

    const close = () => {
        instance.emit('close')
    }

    return {
        node: instance,
        evts: registered.evts,
        config: registered.config,
        sent,
        warnings,
        errors,
        baseEmitted,
        datastore,
        stateStore,
        makeConn,
        close
    }
}

describe('ui-time-range server node: Per-Client mode', () => {
    it('honors emitOnConnect true/false and preserves _client.user metadata', () => {
        const h1 = createHarness({ stateScope: 'client', emitOnConnect: true })
        const connA = h1.makeConn('sock-A', { username: 'alice' })
        h1.evts.onSocket['widget-action'](connA, h1.node.id, {
            payload: { intent: 'init', mode: 'relative', preset: '1h', timezone: 'UTC', refreshInterval: 0 },
            _client: { socketId: 'sock-A', user: { username: 'alice', role: 'operator' } }
        })
        assert.equal(h1.sent.length, 1)
        assert.equal(h1.sent[0].topic, 'timeRange')
        assert.equal(h1.sent[0].payload.trigger, 'init')
        assert.equal(h1.sent[0].payload.preset, '1h')
        assert.deepEqual(h1.sent[0]._client, { socketId: 'sock-A', user: { username: 'alice', role: 'operator' } })
        h1.close()

        const h2 = createHarness({ stateScope: 'client', emitOnConnect: false })
        const connB = h2.makeConn('sock-B')
        h2.evts.onSocket['widget-action'](connB, h2.node.id, {
            payload: { intent: 'init', mode: 'relative', preset: '1h', timezone: 'UTC', refreshInterval: 0 }
        })
        assert.equal(h2.sent.length, 0)
        h2.close()
    })

    it('isolates Client A and Client B selections and clamps only the violating socket', () => {
        const h = createHarness({ stateScope: 'client', maxRange: '7d' })
        const connA = h.makeConn('sock-A')
        const connB = h.makeConn('sock-B')

        h.evts.onSocket['widget-action'](connA, h.node.id, {
            payload: { intent: 'user', mode: 'relative', preset: '1h', timezone: 'UTC', refreshInterval: 0 }
        })
        h.evts.onSocket['widget-action'](connB, h.node.id, {
            payload: { intent: 'user', mode: 'relative', preset: '30d', timezone: 'UTC', refreshInterval: 0 }
        })

        assert.equal(h.sent.length, 2)
        assert.equal(h.sent[0]._client.socketId, 'sock-A')
        assert.equal(h.sent[0].payload.preset, '1h')
        assert.equal(connA.emitted.length, 0)

        assert.equal(h.sent[1]._client.socketId, 'sock-B')
        assert.equal(h.sent[1].payload.durationMs, 7 * 86400 * 1000)
        assert.equal(connB.emitted.length, 1)
        assert.equal(connB.emitted[0].payload.payload._sync, true)
        assert.equal(connB.emitted[0].payload.payload.clamped, true)
        assert.deepEqual(connB.emitted[0].payload.payload.reasons, ['maxRange'])
        // Global datastore is untouched in Per-Client mode
        assert.equal(h.datastore.size, 0)
        h.close()
    })

    it('does not double-step when Per-Client sends applied step timestamps', () => {
        const h = createHarness({ stateScope: 'client' })
        const connA = h.makeConn('sock-A')
        const start = Date.parse('2026-12-20T10:00:00.000Z')
        const end = Date.parse('2026-12-20T11:00:00.000Z')
        h.evts.onSocket['widget-action'](connA, h.node.id, {
            payload: {
                intent: 'step',
                mode: 'absolute',
                preset: null,
                start,
                end,
                timezone: 'UTC',
                refreshInterval: 0,
                applied: true
            }
        })
        assert.equal(h.sent.length, 1)
        assert.equal(h.sent[0].payload.trigger, 'step')
        assert.equal(h.sent[0].payload.start, start)
        assert.equal(h.sent[0].payload.end, end)
        assert.equal(h.sent[0].payload.live, false)
        h.close()
    })

    it('prevents input loops by default while allowing emitOnInput and explicit refresh', () => {
        const h = createHarness({ stateScope: 'client', emitOnInput: false })
        h.evts.onInput({ payload: '24h', _client: { socketId: 'sock-A' } }, (m) => h.sent.push(m))
        assert.equal(h.sent.length, 0)
        assert.equal(h.baseEmitted.length, 1)
        assert.equal(h.baseEmitted[0].payload.payload.resolved.preset, '24h')
        assert.equal(h.baseEmitted[0].payload._client.socketId, 'sock-A')

        // Explicit refresh always emits
        h.evts.onInput({ payload: { action: 'refresh' }, _client: { socketId: 'sock-A' } }, (m) => h.sent.push(m))
        assert.equal(h.sent.length, 1)
        assert.equal(h.sent[0].payload.trigger, 'refresh')
        h.close()

        const hLoop = createHarness({ stateScope: 'client', emitOnInput: true })
        hLoop.evts.onInput({ payload: '6h' }, (m) => hLoop.sent.push(m))
        assert.equal(hLoop.sent.length, 1)
        assert.equal(hLoop.sent[0].payload.trigger, 'input')
        assert.equal(hLoop.sent[0].payload.preset, '6h')
        hLoop.close()
    })
})

describe('ui-time-range server node: Shared mode & timers', () => {
    it('persists to datastore, broadcasts to all clients without _client, and restores on re-init', () => {
        const h1 = createHarness({ stateScope: 'shared', defaultPreset: '1h', defaultRefresh: 0 })
        assert.equal(h1.datastore.get(h1.node.id).payload.state.preset, '1h')

        const connA = h1.makeConn('sock-A')
        h1.evts.onSocket['widget-action'](connA, h1.node.id, {
            payload: { intent: 'user', mode: 'relative', preset: '6h', timezone: 'UTC', refreshInterval: 0 }
        })
        assert.equal(h1.sent.length, 1)
        assert.equal(h1.sent[0].payload.preset, '6h')
        assert.equal(h1.sent[0]._client, undefined)
        assert.ok(h1.baseEmitted.length >= 1)
        assert.equal(h1.baseEmitted.at(-1).payload.payload.state.preset, '6h')
        h1.close()

        // Simulate redeploy/restart using same datastore map
        const h2 = createHarness({ stateScope: 'shared', defaultPreset: '1h' }, h1.datastore)
        assert.equal(h2.datastore.get(h2.node.id).payload.state.preset, '6h')
        h2.close()
    })

    it('runs single server refresh timer, pauses on step back, resumes on rolling preset, and clears on close', (t) => {
        t.mock.timers.enable({ apis: ['setInterval'] })
        const h = createHarness({ stateScope: 'shared', defaultPreset: '1h', defaultRefresh: 5000 })

        t.mock.timers.tick(5000)
        assert.equal(h.sent.length, 1)
        assert.equal(h.sent[0].payload.trigger, 'refresh')
        assert.equal(h.sent[0]._client, undefined)

        t.mock.timers.tick(5000)
        assert.equal(h.sent.length, 2)

        // Step backward converts to absolute and stops timer
        const connA = h.makeConn('sock-A')
        h.evts.onSocket['widget-action'](connA, h.node.id, {
            payload: { intent: 'step', direction: -1 }
        })
        assert.equal(h.sent.length, 3)
        assert.equal(h.sent[2].payload.mode, 'absolute')
        assert.equal(h.sent[2].payload.live, false)

        t.mock.timers.tick(15000)
        assert.equal(h.sent.length, 3)

        // Picking a rolling preset resumes live timer
        h.evts.onSocket['widget-action'](connA, h.node.id, {
            payload: { intent: 'user', mode: 'relative', preset: '15m', refreshInterval: 5000 }
        })
        assert.equal(h.sent.length, 4)
        assert.equal(h.sent[3].payload.live, true)

        t.mock.timers.tick(5000)
        assert.equal(h.sent.length, 5)
        assert.equal(h.sent[4].payload.trigger, 'refresh')

        // Closing tears down timer completely
        h.close()
        t.mock.timers.tick(20000)
        assert.equal(h.sent.length, 5)
    })

    it('supports msg.enabled pause/resume and msg.ui_update overrides', (t) => {
        t.mock.timers.enable({ apis: ['setInterval'] })
        const h = createHarness({ stateScope: 'shared', defaultPreset: '1h', defaultRefresh: 5000 })

        h.evts.onInput({ enabled: false })
        assert.equal(h.stateStore.get(h.node.id).enabled, false)

        // Actions ignored while disabled
        const connA = h.makeConn('sock-A')
        h.evts.onSocket['widget-action'](connA, h.node.id, {
            payload: { intent: 'user', mode: 'relative', preset: '24h' }
        })
        assert.equal(h.sent.length, 0)

        t.mock.timers.tick(10000)
        assert.equal(h.sent.length, 0)

        // Re-enable resumes ticking
        h.evts.onInput({ enabled: true })
        t.mock.timers.tick(5000)
        assert.equal(h.sent.length, 1)

        // msg.ui_update applies validated overrides
        h.evts.onInput({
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
        const h = createHarness({ stateScope: 'shared', defaultPreset: '1h' })
        h.evts.onInput({ payload: 'not-a-preset' })
        assert.equal(h.warnings.length, 1)
        assert.equal(h.datastore.get(h.node.id).payload.state.preset, '1h')

        h.evts.onInput({ payload: { start: 2000, end: 1000 } })
        assert.equal(h.warnings.length, 2)
        assert.equal(h.datastore.get(h.node.id).payload.state.preset, '1h')

        h.evts.onInput({ ui_update: { timezone: 'Invalid/Zone' } })
        assert.equal(h.warnings.length, 3)
        h.close()
    })
})

describe('build artifact sanity check', () => {
    it('produces an offline UMD bundle with externalized Vue/Vuex and zero CDN URLs', () => {
        const bundlePath = path.resolve(__dirname, '..', 'resources', 'ui-time-range.umd.js')
        assert.equal(fs.existsSync(bundlePath), true, 'resources/ui-time-range.umd.js must exist (run npm run build)')
        const content = fs.readFileSync(bundlePath, 'utf8')
        assert.ok(content.length > 1000, 'Bundle should be non-empty')
        assert.ok(content.includes('UITimeRange'), 'Bundle should expose UITimeRange')
        assert.equal(/https?:\/\/(cdn\.|unpkg\.com|cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com)/i.test(content), false, 'Bundle must not reference external CDNs')
        assert.equal(content.includes('Vue'), true, 'Bundle should reference external Vue global')
    })
})
