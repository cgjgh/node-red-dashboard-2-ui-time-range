'use strict'

const timeMath = require('../lib/time-math.js')

function toBoolean (value, fallback) {
    if (typeof value === 'boolean') return value
    if (value === 'true' || value === 1 || value === '1') return true
    if (value === 'false' || value === 0 || value === '0') return false
    return fallback
}

function parseJsonOrValue (val) {
    if (typeof val !== 'string') return val
    const trimmed = val.trim()
    if (!trimmed) return undefined
    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
        try {
            return JSON.parse(trimmed)
        } catch {
            return val
        }
    }
    return val
}

function parseRefreshIntervalsConfig (raw) {
    const parsed = parseJsonOrValue(raw)
    if (Array.isArray(parsed)) {
        return timeMath.normalizeRefreshIntervals(parsed)
    }
    if (typeof parsed === 'string' && parsed.trim()) {
        const items = parsed.split(',').map((s) => s.trim()).filter(Boolean)
        return timeMath.normalizeRefreshIntervals(items)
    }
    return timeMath.DEFAULT_REFRESH_INTERVALS.slice()
}

function parsePresetsConfig (raw) {
    const parsed = parseJsonOrValue(raw)
    return timeMath.normalizePresets(parsed)
}

function extractClientMeta (conn, incomingMsg) {
    const existing = (incomingMsg && incomingMsg._client && typeof incomingMsg._client === 'object')
        ? { ...incomingMsg._client }
        : {}

    if (conn) {
        if (!existing.socketId && conn.id) {
            existing.socketId = conn.id
        }
        const connUser = conn.user || (conn.handshake && conn.handshake.auth && conn.handshake.auth.user)
        if (connUser !== undefined && existing.user === undefined) {
            existing.user = connUser
        }
    }

    return Object.keys(existing).length > 0 ? existing : undefined
}

function hasControlKeys (obj) {
    const keys = ['preset', 'start', 'end', 'mode', 'refreshInterval', 'timezone', 'action']
    return keys.some((k) => Object.prototype.hasOwnProperty.call(obj, k))
}

module.exports = function (RED) {
    function UITimeRangeNode (config) {
        RED.nodes.createNode(this, config)
        const node = this

        const group = RED.nodes.getNode(config.group)
        if (!group) {
            node.error('No ui-group configured for ui-time-range node')
            return
        }

        const base = typeof group.getBase === 'function' ? group.getBase() : null

        // Initial normalized runtime configuration (mutated safely by msg.ui_update)
        const rawTimezone = (typeof config.timezone === 'string' && config.timezone.trim())
            ? config.timezone.trim()
            : 'local'
        const tzCheck = timeMath.resolveTimeZone(rawTimezone)
        if (!tzCheck.valid) {
            node.warn(`Invalid configured timezone "${rawTimezone}", falling back to "local"`)
        }

        const defaultPreset = (typeof config.defaultPreset === 'string' && timeMath.isValidPresetKey(config.defaultPreset.trim()))
            ? config.defaultPreset.trim()
            : '1h'
        const defaultRefresh = timeMath.sanitizeRefreshInterval(config.defaultRefresh) ?? 0
        const maxRangeRaw = config.maxRange
        const initialMaxRangeMs = (maxRangeRaw !== undefined && maxRangeRaw !== null && String(maxRangeRaw).trim() !== '')
            ? timeMath.parseDuration(maxRangeRaw)
            : null

        const runtimeConfig = {
            label: typeof config.label === 'string' ? config.label : '',
            topic: typeof config.topic === 'string' ? config.topic : '',
            placement: config.placement === 'header' ? 'header' : 'group',
            stateScope: config.stateScope === 'shared' ? 'shared' : 'client',
            persistClientState: toBoolean(config.persistClientState, true),
            emitOnConnect: toBoolean(config.emitOnConnect, true),
            emitOnInput: toBoolean(config.emitOnInput, false),
            defaultPreset,
            presets: parsePresetsConfig(config.presets),
            defaultRefresh,
            refreshIntervals: parseRefreshIntervalsConfig(config.refreshIntervals),
            timezone: tzCheck.valid ? (rawTimezone.toLowerCase() === 'local' ? 'local' : tzCheck.timezone) : 'local',
            allowTimezoneSwitch: toBoolean(config.allowTimezoneSwitch, true),
            weekStart: Number(config.weekStart) === 0 ? 0 : 1,
            maxRangeMs: initialMaxRangeMs,
            disallowFuture: toBoolean(config.disallowFuture, true)
        }

        // Write normalized config back so Dashboard 2 sends clean props to client
        config.placement = runtimeConfig.placement
        config.stateScope = runtimeConfig.stateScope
        config.persistClientState = runtimeConfig.persistClientState
        config.emitOnConnect = runtimeConfig.emitOnConnect
        config.emitOnInput = runtimeConfig.emitOnInput
        config.defaultPreset = runtimeConfig.defaultPreset
        config.presets = runtimeConfig.presets
        config.defaultRefresh = runtimeConfig.defaultRefresh
        config.refreshIntervals = runtimeConfig.refreshIntervals
        config.timezone = runtimeConfig.timezone
        config.allowTimezoneSwitch = runtimeConfig.allowTimezoneSwitch
        config.weekStart = runtimeConfig.weekStart
        config.maxRangeMs = runtimeConfig.maxRangeMs
        config.disallowFuture = runtimeConfig.disallowFuture

        let isDisabled = false
        let sharedTimer = null
        let sharedState = {
            mode: 'relative',
            preset: runtimeConfig.defaultPreset,
            start: null,
            end: null,
            timezone: runtimeConfig.timezone,
            refreshInterval: runtimeConfig.defaultRefresh,
            live: false
        }
        let sharedResolved = null

        function getBuildOptions (trigger, overrides = {}) {
            return {
                now: overrides.now,
                weekStart: runtimeConfig.weekStart,
                presets: runtimeConfig.presets,
                maxRangeMs: runtimeConfig.maxRangeMs,
                disallowFuture: runtimeConfig.disallowFuture,
                timezone: runtimeConfig.timezone,
                trigger
            }
        }

        function emitDownstream (payload, clientMeta, sendFn) {
            const outMsg = { payload }
            if (runtimeConfig.topic) {
                outMsg.topic = runtimeConfig.topic
            }
            if (runtimeConfig.stateScope === 'client' && clientMeta) {
                outMsg._client = clientMeta
            }
            if (typeof sendFn === 'function') {
                sendFn(outMsg)
            } else {
                node.send(outMsg)
            }
        }

        function syncToClients (envelope, targetConn) {
            if (targetConn && typeof targetConn.emit === 'function') {
                targetConn.emit('msg-input:' + node.id, envelope)
                return
            }
            if (base && typeof base.emit === 'function') {
                base.emit('msg-input:' + node.id, envelope, node)
            }
        }

        function makeSyncEnvelope (state, resolved, extra = {}) {
            return {
                payload: {
                    _sync: true,
                    state,
                    resolved,
                    ...(extra.clamped ? { clamped: true, reasons: extra.reasons || [] } : {})
                },
                ...(extra._client ? { _client: extra._client } : {})
            }
        }

        function saveSharedDatastore (state, resolved) {
            if (runtimeConfig.stateScope !== 'shared') return
            const envelope = makeSyncEnvelope(state, resolved)
            if (base && base.stores && base.stores.data && typeof base.stores.data.save === 'function') {
                base.stores.data.save(base, node, envelope)
            }
        }

        function clearSharedTimer () {
            if (sharedTimer !== null) {
                clearInterval(sharedTimer)
                sharedTimer = null
            }
        }

        function scheduleSharedTimer () {
            clearSharedTimer()
            if (runtimeConfig.stateScope !== 'shared') return
            if (isDisabled) return
            if (!sharedState.live) return
            if (!sharedState.refreshInterval || sharedState.refreshInterval < timeMath.MIN_REFRESH_MS) return

            sharedTimer = setInterval(() => {
                if (isDisabled || !sharedState.live) {
                    clearSharedTimer()
                    return
                }
                const result = timeMath.buildNormalizedPayload(sharedState, getBuildOptions('refresh'))
                if (result.error) {
                    node.warn(`Shared refresh error: ${result.error}`)
                    return
                }
                sharedState = result.state
                sharedResolved = result.payload
                saveSharedDatastore(sharedState, sharedResolved)
                syncToClients(makeSyncEnvelope(sharedState, sharedResolved))
                emitDownstream(result.payload)
            }, sharedState.refreshInterval)
        }

        function initSharedState () {
            if (runtimeConfig.stateScope !== 'shared') return
            let restored = null
            if (base && base.stores && base.stores.data && typeof base.stores.data.get === 'function') {
                const stored = base.stores.data.get(node.id)
                if (stored && stored.payload && stored.payload._sync && stored.payload.state) {
                    restored = stored.payload.state
                }
            }
            const candidate = restored || sharedState
            const result = timeMath.buildNormalizedPayload(candidate, getBuildOptions('init'))
            if (result.error) {
                node.warn(`Could not restore saved state (${result.error}); using defaults`)
                const fallback = timeMath.buildNormalizedPayload({
                    mode: 'relative',
                    preset: runtimeConfig.defaultPreset,
                    timezone: runtimeConfig.timezone,
                    refreshInterval: runtimeConfig.defaultRefresh
                }, getBuildOptions('init'))
                sharedState = fallback.state
                sharedResolved = fallback.payload
            } else {
                sharedState = result.state
                sharedResolved = result.payload
            }
            saveSharedDatastore(sharedState, sharedResolved)
            scheduleSharedTimer()
        }

        function resolveControlIntent (intent, currentState, currentResolved, trigger) {
            const baseState = {
                mode: currentState.mode,
                preset: currentState.preset,
                start: currentState.start,
                end: currentState.end,
                timezone: currentState.timezone,
                refreshInterval: currentState.refreshInterval
            }

            if (typeof intent === 'string') {
                const key = intent.trim()
                if (!timeMath.isValidPresetKey(key)) {
                    return { error: `Unknown preset "${key}"` }
                }
                baseState.mode = 'relative'
                baseState.preset = key
                baseState.start = null
                baseState.end = null
                return timeMath.buildNormalizedPayload(baseState, getBuildOptions(trigger))
            }

            if (!intent || typeof intent !== 'object' || Array.isArray(intent)) {
                return { error: 'Invalid time-range payload' }
            }

            // Timezone update
            if (intent.timezone !== undefined) {
                const tzRes = timeMath.resolveTimeZone(intent.timezone)
                if (!tzRes.valid) {
                    return { error: `Invalid timezone "${String(intent.timezone)}"` }
                }
                baseState.timezone = String(intent.timezone).trim().toLowerCase() === 'local'
                    ? 'local'
                    : tzRes.timezone
            }

            // Refresh interval update
            if (intent.refreshInterval !== undefined) {
                const sanitized = timeMath.sanitizeRefreshInterval(intent.refreshInterval)
                if (sanitized === null) {
                    return { error: `Invalid refreshInterval "${String(intent.refreshInterval)}"` }
                }
                baseState.refreshInterval = sanitized
            }

            const action = intent.action || intent.intent

            // Step actions
            if (action === 'step' || action === 'stepBack' || action === 'stepForward') {
                const dir = action === 'stepBack'
                    ? -1
                    : (action === 'stepForward' ? 1 : (Number(intent.direction) >= 0 ? 1 : -1))
                // Resolve current range first if we have no resolved endpoints
                let activeResolved = currentResolved
                if (!activeResolved || activeResolved.start === undefined || activeResolved.end === undefined) {
                    const pre = timeMath.buildNormalizedPayload(baseState, getBuildOptions('step'))
                    if (pre.error) return pre
                    activeResolved = pre.payload
                }
                const stepped = timeMath.stepRange(activeResolved, dir, {
                    disallowFuture: runtimeConfig.disallowFuture
                })
                if (stepped.error) return stepped
                baseState.mode = 'absolute'
                baseState.preset = null
                baseState.start = stepped.start
                baseState.end = stepped.end
                const result = timeMath.buildNormalizedPayload(baseState, getBuildOptions('step'))
                if (result.error) return result
                if (stepped.clamped) {
                    result.clamped = true
                    result.reasons = Array.from(new Set([...(result.reasons || []), ...(stepped.reasons || [])]))
                }
                return result
            }

            // Explicit preset selection
            if (intent.preset !== undefined && intent.preset !== null && intent.preset !== '') {
                const key = typeof intent.preset === 'string' ? intent.preset.trim() : ''
                if (!timeMath.isValidPresetKey(key)) {
                    return { error: `Unknown preset "${String(intent.preset)}"` }
                }
                baseState.mode = 'relative'
                baseState.preset = key
                baseState.start = null
                baseState.end = null
                return timeMath.buildNormalizedPayload(baseState, getBuildOptions(trigger))
            }

            // Explicit absolute range
            if (intent.start !== undefined || intent.end !== undefined) {
                if (intent.start === undefined || intent.end === undefined) {
                    return { error: 'Absolute range requires both "start" and "end"' }
                }
                baseState.mode = 'absolute'
                baseState.preset = null
                baseState.start = intent.start
                baseState.end = intent.end
                return timeMath.buildNormalizedPayload(baseState, getBuildOptions(trigger))
            }

            return timeMath.buildNormalizedPayload(baseState, getBuildOptions(trigger))
        }

        function handleWidgetAction (conn, id, msg) {
            if (id !== node.id) return
            if (isDisabled) return

            const raw = (msg && typeof msg === 'object' && msg.payload !== undefined) ? msg.payload : msg
            if (!raw || typeof raw !== 'object') {
                node.warn('Ignored invalid widget-action payload')
                return
            }

            const intentName = raw.intent || 'user'
            const trigger = ['init', 'user', 'step', 'refresh'].includes(intentName) ? intentName : 'user'
            const clientMeta = extractClientMeta(conn, msg)

            if (runtimeConfig.stateScope === 'shared') {
                // In shared mode, init just returns current shared state to the connecting client
                if (intentName === 'init') {
                    syncToClients(makeSyncEnvelope(sharedState, sharedResolved), conn)
                    if (runtimeConfig.emitOnConnect) {
                        const initRes = timeMath.buildNormalizedPayload(sharedState, getBuildOptions('init'))
                        if (!initRes.error) {
                            sharedState = initRes.state
                            sharedResolved = initRes.payload
                            saveSharedDatastore(sharedState, sharedResolved)
                            emitDownstream(initRes.payload)
                        }
                    }
                    return
                }

                const result = resolveControlIntent(
                    intentName === 'step' ? { ...raw, action: 'step' } : raw,
                    sharedState,
                    sharedResolved,
                    trigger
                )
                if (result.error) {
                    node.warn(`Rejected widget action: ${result.error}`)
                    return
                }
                sharedState = result.state
                sharedResolved = result.payload
                saveSharedDatastore(sharedState, sharedResolved)
                scheduleSharedTimer()
                syncToClients(makeSyncEnvelope(sharedState, sharedResolved, {
                    clamped: result.clamped,
                    reasons: result.reasons
                }))
                emitDownstream(result.payload)
                return
            }

            // Per-Client mode
            const fallbackState = {
                mode: 'relative',
                preset: runtimeConfig.defaultPreset,
                start: null,
                end: null,
                timezone: runtimeConfig.timezone,
                refreshInterval: runtimeConfig.defaultRefresh
            }
            const clientBaseState = {
                mode: raw.mode === 'absolute' ? 'absolute' : (raw.preset ? 'relative' : fallbackState.mode),
                preset: raw.preset !== undefined ? raw.preset : fallbackState.preset,
                start: raw.start !== undefined ? raw.start : null,
                end: raw.end !== undefined ? raw.end : null,
                timezone: raw.timezone !== undefined ? raw.timezone : fallbackState.timezone,
                refreshInterval: raw.refreshInterval !== undefined ? raw.refreshInterval : fallbackState.refreshInterval
            }

            const isAlreadyAppliedStep = intentName === 'step' && raw.applied === true && raw.start !== undefined && raw.end !== undefined
            const intentPayload = isAlreadyAppliedStep
                ? {
                    mode: 'absolute',
                    preset: null,
                    start: raw.start,
                    end: raw.end,
                    timezone: raw.timezone,
                    refreshInterval: raw.refreshInterval
                }
                : (intentName === 'step' ? { ...raw, action: 'step' } : raw)
            const result = resolveControlIntent(
                intentPayload,
                clientBaseState,
                raw.mode === 'absolute' && raw.start !== undefined && raw.end !== undefined
                    ? { start: raw.start, end: raw.end }
                    : null,
                trigger
            )
            if (result.error) {
                node.warn(`Rejected client widget action: ${result.error}`)
                return
            }

            if (result.clamped || intentName === 'step' || intentName === 'init') {
                // Send normalized/clamped state back only to the requesting socket
                if (result.clamped) {
                    syncToClients(makeSyncEnvelope(result.state, result.payload, {
                        clamped: true,
                        reasons: result.reasons
                    }), conn)
                }
            }

            if (intentName === 'init' && !runtimeConfig.emitOnConnect) {
                return
            }

            emitDownstream(result.payload, clientMeta)
        }

        function applyUiUpdate (update, msg) {
            if (!update || typeof update !== 'object' || Array.isArray(update)) {
                node.warn('Ignored invalid msg.ui_update (expected object)')
                return null
            }

            const sanitized = {}
            if (typeof update.label === 'string') {
                runtimeConfig.label = update.label
                sanitized.label = update.label
            }
            if (Array.isArray(update.presets)) {
                runtimeConfig.presets = timeMath.normalizePresets(update.presets)
                sanitized.presets = runtimeConfig.presets
            }
            if (Array.isArray(update.refreshIntervals)) {
                runtimeConfig.refreshIntervals = timeMath.normalizeRefreshIntervals(update.refreshIntervals)
                sanitized.refreshIntervals = runtimeConfig.refreshIntervals
            }
            if (update.timezone !== undefined) {
                const tzRes = timeMath.resolveTimeZone(update.timezone)
                if (!tzRes.valid) {
                    node.warn(`Ignored invalid msg.ui_update.timezone "${String(update.timezone)}"`)
                } else {
                    const normalizedTz = String(update.timezone).trim().toLowerCase() === 'local'
                        ? 'local'
                        : tzRes.timezone
                    runtimeConfig.timezone = normalizedTz
                    sanitized.timezone = normalizedTz
                }
            }
            if (update.maxRange !== undefined) {
                if (update.maxRange === '' || update.maxRange === null || update.maxRange === 0) {
                    runtimeConfig.maxRangeMs = null
                    sanitized.maxRangeMs = null
                } else {
                    const parsed = timeMath.parseDuration(update.maxRange)
                    if (parsed === null) {
                        node.warn(`Ignored invalid msg.ui_update.maxRange "${String(update.maxRange)}"`)
                    } else {
                        runtimeConfig.maxRangeMs = parsed
                        sanitized.maxRangeMs = parsed
                    }
                }
            }
            if (typeof update.disallowFuture === 'boolean') {
                runtimeConfig.disallowFuture = update.disallowFuture
                sanitized.disallowFuture = update.disallowFuture
            }
            if (update.placement === 'header' || update.placement === 'group') {
                runtimeConfig.placement = update.placement
                sanitized.placement = update.placement
            }

            if (Object.keys(sanitized).length === 0) return null

            if (base && base.stores && base.stores.state && typeof base.stores.state.set === 'function') {
                for (const [k, v] of Object.entries(sanitized)) {
                    base.stores.state.set(base, node, msg, k, v)
                }
            }

            return sanitized
        }

        function onInput (msg, send, done) {
            const finish = () => {
                if (typeof done === 'function') done()
            }

            if (!msg || typeof msg !== 'object') {
                finish()
                return
            }

            // Internal sync echo guard
            if (msg.payload && typeof msg.payload === 'object' && msg.payload._sync === true) {
                finish()
                return
            }

            // 1. Handle msg.enabled
            if (typeof msg.enabled === 'boolean') {
                isDisabled = !msg.enabled
                if (base && base.stores && base.stores.state && typeof base.stores.state.set === 'function') {
                    base.stores.state.set(base, node, msg, 'enabled', msg.enabled)
                }
                if (runtimeConfig.stateScope === 'shared') {
                    scheduleSharedTimer()
                }
                syncToClients({
                    enabled: msg.enabled,
                    ...(msg._client ? { _client: msg._client } : {})
                })
            }

            // 2. Handle msg.ui_update
            if (msg.ui_update !== undefined) {
                const sanitized = applyUiUpdate(msg.ui_update, msg)
                if (sanitized) {
                    syncToClients({
                        ui_update: sanitized,
                        ...(msg._client ? { _client: msg._client } : {})
                    })
                    if (runtimeConfig.stateScope === 'shared') {
                        const res = timeMath.buildNormalizedPayload(sharedState, getBuildOptions('input'))
                        if (!res.error) {
                            sharedState = res.state
                            sharedResolved = res.payload
                            saveSharedDatastore(sharedState, sharedResolved)
                            scheduleSharedTimer()
                            syncToClients(makeSyncEnvelope(sharedState, sharedResolved, {
                                clamped: res.clamped,
                                reasons: res.reasons
                            }))
                        }
                    }
                }
            }

            // 3. Handle msg.payload control input
            const payload = msg.payload
            const shouldProcessPayload = (typeof payload === 'string' && payload.trim() !== '') ||
                (payload && typeof payload === 'object' && !Array.isArray(payload) && hasControlKeys(payload))

            if (shouldProcessPayload) {
                const explicitRefresh = typeof payload === 'object' && payload.action === 'refresh'
                const trigger = explicitRefresh
                    ? 'refresh'
                    : (typeof payload === 'object' && (payload.action === 'stepBack' || payload.action === 'stepForward') ? 'step' : 'input')

                if (runtimeConfig.stateScope === 'shared') {
                    const result = resolveControlIntent(payload, sharedState, sharedResolved, trigger)
                    if (result.error) {
                        node.warn(`Ignored invalid msg.payload: ${result.error}`)
                    } else {
                        sharedState = result.state
                        sharedResolved = result.payload
                        saveSharedDatastore(sharedState, sharedResolved)
                        scheduleSharedTimer()
                        syncToClients(makeSyncEnvelope(sharedState, sharedResolved, {
                            clamped: result.clamped,
                            reasons: result.reasons
                        }))
                        if (runtimeConfig.emitOnInput || explicitRefresh) {
                            emitDownstream(result.payload, undefined, send)
                        }
                    }
                } else {
                    const baseState = {
                        mode: 'relative',
                        preset: runtimeConfig.defaultPreset,
                        start: null,
                        end: null,
                        timezone: runtimeConfig.timezone,
                        refreshInterval: runtimeConfig.defaultRefresh
                    }
                    const result = resolveControlIntent(payload, baseState, null, trigger)
                    if (result.error) {
                        node.warn(`Ignored invalid msg.payload: ${result.error}`)
                    } else {
                        const clientMeta = extractClientMeta(null, msg)
                        syncToClients(makeSyncEnvelope(result.state, result.payload, {
                            clamped: result.clamped,
                            reasons: result.reasons,
                            _client: clientMeta
                        }))
                        if (runtimeConfig.emitOnInput || explicitRefresh) {
                            emitDownstream(result.payload, clientMeta, send)
                        }
                    }
                }
            }

            finish()
        }

        const evts = {
            onAction: false,
            onChange: false,
            onInput,
            onSocket: {
                'widget-action': handleWidgetAction
            }
        }

        initSharedState()
        group.register(node, config, evts)

        node.on('close', () => {
            clearSharedTimer()
        })
    }

    RED.nodes.registerType('ui-time-range', UITimeRangeNode)
}
