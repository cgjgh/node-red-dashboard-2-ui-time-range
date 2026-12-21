<template>
    <div
        class="nrdb-tr-host"
        :class="[
            { 'nrdb-tr-host--teleported': useHeaderTeleport },
            props.className || ''
        ]"
    >
        <Teleport v-if="useHeaderTeleport" to="#app-bar-actions">
            <div
                class="nrdb-tr-toolbar nrdb-tr-toolbar--header"
                :class="{ 'nrdb-tr-toolbar--disabled': isDisabled }"
                role="group"
                :aria-label="effectiveLabel || 'Time range selector'"
            >
                <span v-if="effectiveLabel" class="nrdb-tr-label">{{ effectiveLabel }}</span>

                <div ref="anchorGroup" class="nrdb-tr-group">
                    <button
                        type="button"
                        class="nrdb-tr-btn"
                        :disabled="isDisabled"
                        aria-label="Step backward"
                        title="Step backward"
                        @click="step(-1)"
                    >
                        &laquo;
                    </button>
                    <div class="nrdb-tr-divider" aria-hidden="true" />
                    <button
                        type="button"
                        class="nrdb-tr-btn nrdb-tr-range-btn"
                        :disabled="isDisabled"
                        :aria-expanded="popoverOpen"
                        aria-haspopup="dialog"
                        :title="rangeTooltip"
                        @click="togglePopover"
                    >
                        <svg
                            class="nrdb-tr-icon"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="2"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            aria-hidden="true"
                        >
                            <circle cx="12" cy="12" r="9" />
                            <polyline points="12 7 12 12 15 14" />
                        </svg>
                        <span class="nrdb-tr-range-text">{{ displayLabel }}</span>
                        <span class="nrdb-tr-tz-badge">{{ tzBadge }}</span>
                        <svg
                            class="nrdb-tr-chevron"
                            :class="{ 'nrdb-tr-chevron--open': popoverOpen }"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="2.2"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            aria-hidden="true"
                        >
                            <polyline points="6 9 12 15 18 9" />
                        </svg>
                    </button>
                    <div class="nrdb-tr-divider" aria-hidden="true" />
                    <button
                        type="button"
                        class="nrdb-tr-btn"
                        :disabled="isDisabled || stepForwardDisabled"
                        aria-label="Step forward"
                        title="Step forward"
                        @click="step(1)"
                    >
                        &raquo;
                    </button>
                </div>

                <RefreshMenu
                    :refresh-interval="currentState.refreshInterval"
                    :intervals="effectiveRefreshIntervals"
                    :live="resolved.live"
                    :disabled="isDisabled"
                    @refresh="onManualRefresh"
                    @select-interval="onSelectRefreshInterval"
                />

                <span v-if="clampNotice" class="nrdb-tr-notice-pill" :title="clampNotice">
                    Clamped
                </span>
            </div>
        </Teleport>

        <div
            v-else
            class="nrdb-tr-toolbar"
            :class="{ 'nrdb-tr-toolbar--disabled': isDisabled }"
            role="group"
            :aria-label="effectiveLabel || 'Time range selector'"
        >
            <span v-if="effectiveLabel" class="nrdb-tr-label">{{ effectiveLabel }}</span>

            <div ref="anchorGroup" class="nrdb-tr-group">
                <button
                    type="button"
                    class="nrdb-tr-btn"
                    :disabled="isDisabled"
                    aria-label="Step backward"
                    title="Step backward"
                    @click="step(-1)"
                >
                    &laquo;
                </button>
                <div class="nrdb-tr-divider" aria-hidden="true" />
                <button
                    type="button"
                    class="nrdb-tr-btn nrdb-tr-range-btn"
                    :disabled="isDisabled"
                    :aria-expanded="popoverOpen"
                    aria-haspopup="dialog"
                    :title="rangeTooltip"
                    @click="togglePopover"
                >
                    <svg
                        class="nrdb-tr-icon"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        aria-hidden="true"
                    >
                        <circle cx="12" cy="12" r="9" />
                        <polyline points="12 7 12 12 15 14" />
                    </svg>
                    <span class="nrdb-tr-range-text">{{ displayLabel }}</span>
                    <span class="nrdb-tr-tz-badge">{{ tzBadge }}</span>
                    <svg
                        class="nrdb-tr-chevron"
                        :class="{ 'nrdb-tr-chevron--open': popoverOpen }"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2.2"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        aria-hidden="true"
                    >
                        <polyline points="6 9 12 15 18 9" />
                    </svg>
                </button>
                <div class="nrdb-tr-divider" aria-hidden="true" />
                <button
                    type="button"
                    class="nrdb-tr-btn"
                    :disabled="isDisabled || stepForwardDisabled"
                    aria-label="Step forward"
                    title="Step forward"
                    @click="step(1)"
                >
                    &raquo;
                </button>
            </div>

            <RefreshMenu
                :refresh-interval="currentState.refreshInterval"
                :intervals="effectiveRefreshIntervals"
                :live="resolved.live"
                :disabled="isDisabled"
                @refresh="onManualRefresh"
                @select-interval="onSelectRefreshInterval"
            />

            <span v-if="clampNotice" class="nrdb-tr-notice-pill" :title="clampNotice">
                Clamped
            </span>
        </div>

        <RangePopover
            :open="popoverOpen"
            :anchor-el="anchorEl"
            :start-ms="resolved.start"
            :end-ms="resolved.end"
            :mode="currentState.mode"
            :active-preset="currentState.preset"
            :presets="effectivePresets"
            :timezone="currentState.timezone"
            :resolved-timezone="resolved.timezone"
            :allow-timezone-switch="allowTimezoneSwitch"
            :week-start="weekStart"
            :max-range-ms="effectiveMaxRangeMs"
            :disallow-future="effectiveDisallowFuture"
            :clamp-notice="clampNotice"
            @close="popoverOpen = false"
            @select-preset="onSelectPreset"
            @apply="onApplyAbsolute"
            @change-timezone="onChangeTimezone"
        />
    </div>
</template>

<script>
import timeMath from '../../lib/time-math.js'
import RangePopover from './RangePopover.vue'
import RefreshMenu from './RefreshMenu.vue'
import '../styles/theme.css'

export default {
    name: 'UITimeRange',
    components: {
        RangePopover,
        RefreshMenu
    },
    inject: ['$socket', '$dataTracker'],
    props: {
        id: { type: String, required: true },
        props: { type: Object, default: () => ({}) },
        state: { type: Object, default: () => ({}) }
    },
    data () {
        const defaultPreset = (this.props.defaultPreset && timeMath.isValidPresetKey(this.props.defaultPreset))
            ? this.props.defaultPreset
            : '1h'
        const defaultRefresh = timeMath.sanitizeRefreshInterval(this.props.defaultRefresh) ?? 0
        const defaultTz = this.props.timezone || 'local'

        return {
            popoverOpen: false,
            anchorEl: null,
            headerTargetExists: false,
            socketConnected: true,
            runtimeOverrides: {},
            enabledOverride: null,
            clampNotice: '',
            clampNoticeTimer: null,
            clientTimer: null,
            initEmitted: false,
            currentState: {
                mode: 'relative',
                preset: defaultPreset,
                start: null,
                end: null,
                timezone: defaultTz,
                refreshInterval: defaultRefresh,
                live: false
            },
            resolved: {
                start: Date.now() - 3600000,
                end: Date.now(),
                startLocal: '',
                endLocal: '',
                durationMs: 3600000,
                mode: 'relative',
                preset: defaultPreset,
                label: timeMath.formatPresetLabel(defaultPreset, this.props.presets),
                timezone: timeMath.resolveTimeZone(defaultTz).timezone,
                offset: '+00:00',
                refreshInterval: defaultRefresh,
                live: false
            }
        }
    },
    computed: {
        stateScope () {
            return this.props.stateScope === 'shared' ? 'shared' : 'client'
        },
        persistClientState () {
            return this.props.persistClientState !== false
        },
        allowTimezoneSwitch () {
            return this.props.allowTimezoneSwitch !== false
        },
        weekStart () {
            return Number(this.props.weekStart) === 0 ? 0 : 1
        },
        effectivePlacement () {
            const p = this.runtimeOverrides.placement ?? this.state?.placement ?? this.props.placement
            return p === 'header' ? 'header' : 'group'
        },
        useHeaderTeleport () {
            return this.effectivePlacement === 'header' && this.headerTargetExists
        },
        effectiveLabel () {
            if (this.runtimeOverrides.label !== undefined) return this.runtimeOverrides.label
            if (this.state?.label !== undefined) return this.state.label
            return this.props.label || ''
        },
        effectivePresets () {
            const raw = this.runtimeOverrides.presets ?? this.state?.presets ?? this.props.presets
            return timeMath.normalizePresets(raw)
        },
        effectiveRefreshIntervals () {
            const raw = this.runtimeOverrides.refreshIntervals ?? this.state?.refreshIntervals ?? this.props.refreshIntervals
            return timeMath.normalizeRefreshIntervals(raw)
        },
        effectiveMaxRangeMs () {
            if (this.runtimeOverrides.maxRangeMs !== undefined) return this.runtimeOverrides.maxRangeMs
            if (this.state?.maxRangeMs !== undefined) return this.state.maxRangeMs
            return timeMath.parseDuration(this.props.maxRange)
        },
        effectiveDisallowFuture () {
            if (typeof this.runtimeOverrides.disallowFuture === 'boolean') return this.runtimeOverrides.disallowFuture
            if (typeof this.state?.disallowFuture === 'boolean') return this.state.disallowFuture
            return this.props.disallowFuture !== false
        },
        isDisabled () {
            if (this.enabledOverride !== null) return !this.enabledOverride
            if (typeof this.state?.enabled === 'boolean') return !this.state.enabled
            return false
        },
        displayLabel () {
            return this.resolved.label || 'Select range'
        },
        tzBadge () {
            return timeMath.getTimeZoneShortLabel(this.resolved.end, this.resolved.timezone)
        },
        rangeTooltip () {
            if (!this.resolved.startLocal || !this.resolved.endLocal) return this.displayLabel
            return `${this.resolved.startLocal} → ${this.resolved.endLocal}`
        },
        stepForwardDisabled () {
            if (!this.effectiveDisallowFuture) return false
            if (this.currentState.mode === 'relative' && this.currentState.preset) {
                const rolling = timeMath.isRollingPreset(this.currentState.preset) !== null
                const currentPeriod = timeMath.isCurrentPeriodPreset(this.currentState.preset)
                if (rolling || currentPeriod) return true
            }
            return this.resolved.end >= Date.now() - 1000
        },
        storageKey () {
            return `nrdb2-time-range:${this.id}`
        }
    },
    watch: {
        isDisabled (disabled) {
            if (disabled) {
                this.popoverOpen = false
                this.clearClientTimer()
            } else {
                this.scheduleClientTimer()
            }
        },
        effectivePlacement () {
            this.probeHeaderTarget()
        }
    },
    created () {
        if (this.stateScope === 'client' && this.persistClientState) {
            this.restoreLocalState()
        }
        this.recomputeLocal('init')

        if (typeof this.$dataTracker === 'function') {
            this.$dataTracker(
                this.id,
                this.onMsgInput,
                this.onWidgetLoad,
                this.onDynamicProperties
            )
        }
    },
    mounted () {
        this.probeHeaderTarget()
        if (this.$socket && typeof this.$socket.on === 'function') {
            this.socketConnected = this.$socket.connected !== false
            this.$socket.on('connect', this.onSocketConnect)
            this.$socket.on('disconnect', this.onSocketDisconnect)
        }
        this.scheduleClientTimer()
        if (!this.initEmitted) {
            this.initEmitted = true
            this.emitIntent('init', this.currentState)
        }
    },
    beforeUnmount () {
        this.clearClientTimer()
        if (this.clampNoticeTimer) clearTimeout(this.clampNoticeTimer)
        if (this.$socket && typeof this.$socket.off === 'function') {
            this.$socket.off('connect', this.onSocketConnect)
            this.$socket.off('disconnect', this.onSocketDisconnect)
        }
    },
    methods: {
        probeHeaderTarget () {
            const check = () => {
                this.headerTargetExists = typeof document !== 'undefined' && Boolean(document.querySelector('#app-bar-actions'))
            }
            this.$nextTick(() => {
                check()
                if (!this.headerTargetExists && typeof requestAnimationFrame === 'function') {
                    requestAnimationFrame(check)
                }
            })
        },
        onSocketConnect () {
            this.socketConnected = true
            this.scheduleClientTimer()
        },
        onSocketDisconnect () {
            this.socketConnected = false
            this.clearClientTimer()
        },
        restoreLocalState () {
            try {
                const raw = window.localStorage.getItem(this.storageKey)
                if (!raw) return
                const parsed = JSON.parse(raw)
                if (!parsed || typeof parsed !== 'object') return
                const next = { ...this.currentState }
                if (parsed.mode === 'absolute' && Number.isFinite(parsed.start) && Number.isFinite(parsed.end)) {
                    next.mode = 'absolute'
                    next.preset = null
                    next.start = parsed.start
                    next.end = parsed.end
                } else if (typeof parsed.preset === 'string' && timeMath.isValidPresetKey(parsed.preset)) {
                    next.mode = 'relative'
                    next.preset = parsed.preset
                    next.start = null
                    next.end = null
                }
                if (parsed.timezone && (parsed.timezone === 'local' || timeMath.isValidTimeZone(parsed.timezone))) {
                    next.timezone = parsed.timezone
                }
                const sanitizedRefresh = timeMath.sanitizeRefreshInterval(parsed.refreshInterval)
                if (sanitizedRefresh !== null) {
                    next.refreshInterval = sanitizedRefresh
                }
                this.currentState = next
            } catch {
                // Ignore localStorage access errors in restricted environments
            }
        },
        persistLocalState () {
            if (this.stateScope !== 'client' || !this.persistClientState) return
            try {
                window.localStorage.setItem(this.storageKey, JSON.stringify({
                    mode: this.currentState.mode,
                    preset: this.currentState.preset,
                    start: this.currentState.start,
                    end: this.currentState.end,
                    timezone: this.currentState.timezone,
                    refreshInterval: this.currentState.refreshInterval
                }))
            } catch {
                // Ignore quota / security errors
            }
        },
        showClampNotice (reasons) {
            if (!Array.isArray(reasons) || reasons.length === 0) return
            const parts = []
            if (reasons.includes('future')) parts.push('End clamped to now')
            if (reasons.includes('maxRange')) parts.push(`Clamped to max range (${timeMath.formatDurationLabel(this.effectiveMaxRangeMs)})`)
            this.clampNotice = parts.join('; ')
            if (this.clampNoticeTimer) clearTimeout(this.clampNoticeTimer)
            this.clampNoticeTimer = setTimeout(() => {
                this.clampNotice = ''
            }, 6000)
        },
        recomputeLocal (trigger = 'user') {
            const result = timeMath.buildNormalizedPayload(this.currentState, {
                weekStart: this.weekStart,
                presets: this.effectivePresets,
                maxRangeMs: this.effectiveMaxRangeMs,
                disallowFuture: this.effectiveDisallowFuture,
                timezone: this.currentState.timezone,
                trigger
            })
            if (result.error) return result
            this.currentState = result.state
            this.resolved = result.payload
            if (result.clamped) {
                this.showClampNotice(result.reasons)
            }
            return result
        },
        clearClientTimer () {
            if (this.clientTimer !== null) {
                clearInterval(this.clientTimer)
                this.clientTimer = null
            }
        },
        scheduleClientTimer () {
            this.clearClientTimer()
            if (this.stateScope !== 'client') return
            if (this.isDisabled || !this.socketConnected) return
            if (!this.resolved.live) return
            if (!this.currentState.refreshInterval || this.currentState.refreshInterval < timeMath.MIN_REFRESH_MS) return

            this.clientTimer = setInterval(() => {
                if (this.isDisabled || !this.socketConnected || !this.resolved.live) {
                    this.clearClientTimer()
                    return
                }
                const res = this.recomputeLocal('refresh')
                if (res && !res.error) {
                    this.emitIntent('refresh', this.currentState)
                }
            }, this.currentState.refreshInterval)
        },
        emitIntent (intent, payloadState = {}) {
            if (!this.$socket || typeof this.$socket.emit !== 'function') return
            const body = {
                intent,
                mode: payloadState.mode,
                preset: payloadState.preset,
                start: payloadState.start,
                end: payloadState.end,
                timezone: payloadState.timezone,
                refreshInterval: payloadState.refreshInterval
            }
            if (payloadState.direction !== undefined) {
                body.direction = payloadState.direction
            }
            if (payloadState.applied) {
                body.applied = true
            }
            this.$socket.emit('widget-action', this.id, { payload: body })
        },
        applySyncPayload (payload) {
            if (!payload || !payload._sync) return
            if (payload.state && typeof payload.state === 'object') {
                this.currentState = { ...this.currentState, ...payload.state }
            }
            if (payload.resolved && typeof payload.resolved === 'object') {
                this.resolved = { ...this.resolved, ...payload.resolved }
            } else {
                this.recomputeLocal('input')
            }
            if (payload.clamped) {
                this.showClampNotice(payload.reasons)
            }
            if (this.stateScope === 'client') {
                this.persistLocalState()
                this.scheduleClientTimer()
            }
        },
        onWidgetLoad (msg) {
            if (msg && msg.payload && msg.payload._sync) {
                this.applySyncPayload(msg.payload)
            }
            if (msg && typeof msg.enabled === 'boolean') {
                this.enabledOverride = msg.enabled
            }
            if (msg && msg.ui_update && typeof msg.ui_update === 'object') {
                this.runtimeOverrides = { ...this.runtimeOverrides, ...msg.ui_update }
            }
        },
        onDynamicProperties (msg) {
            if (!msg) return
            if (typeof msg.enabled === 'boolean') {
                this.enabledOverride = msg.enabled
            }
            if (msg.ui_update && typeof msg.ui_update === 'object') {
                this.runtimeOverrides = { ...this.runtimeOverrides, ...msg.ui_update }
                if (msg.ui_update.timezone !== undefined) {
                    this.currentState.timezone = msg.ui_update.timezone
                }
                if (this.stateScope === 'client') {
                    this.recomputeLocal('input')
                    this.scheduleClientTimer()
                }
            }
        },
        onMsgInput (msg) {
            if (!msg) return
            if (msg.payload && msg.payload._sync) {
                this.applySyncPayload(msg.payload)
            }
        },
        togglePopover () {
            if (this.isDisabled) return
            this.anchorEl = this.$refs.anchorGroup || null
            this.popoverOpen = !this.popoverOpen
        },
        onSelectPreset (key) {
            const nextState = {
                ...this.currentState,
                mode: 'relative',
                preset: key,
                start: null,
                end: null
            }
            if (this.stateScope === 'shared') {
                this.emitIntent('user', nextState)
                return
            }
            this.currentState = nextState
            const res = this.recomputeLocal('user')
            if (res && !res.error) {
                this.persistLocalState()
                this.scheduleClientTimer()
                this.emitIntent('user', this.currentState)
            }
        },
        onApplyAbsolute ({ start, end, timezone }) {
            const nextState = {
                ...this.currentState,
                mode: 'absolute',
                preset: null,
                start,
                end,
                timezone: timezone || this.currentState.timezone
            }
            if (this.stateScope === 'shared') {
                this.emitIntent('user', nextState)
                return
            }
            this.currentState = nextState
            const res = this.recomputeLocal('user')
            if (res && !res.error) {
                this.persistLocalState()
                this.scheduleClientTimer()
                this.emitIntent('user', this.currentState)
            }
        },
        onChangeTimezone (tz) {
            if (this.stateScope === 'shared') {
                this.emitIntent('user', { ...this.currentState, timezone: tz })
                return
            }
            this.currentState = { ...this.currentState, timezone: tz }
            const res = this.recomputeLocal('user')
            if (res && !res.error) {
                this.persistLocalState()
                this.scheduleClientTimer()
                this.emitIntent('user', this.currentState)
            }
        },
        step (direction) {
            if (this.isDisabled) return
            if (this.stateScope === 'shared') {
                this.emitIntent('step', { ...this.currentState, direction })
                return
            }
            const stepped = timeMath.stepRange(this.resolved, direction, {
                disallowFuture: this.effectiveDisallowFuture
            })
            if (stepped.error) return
            this.currentState = {
                ...this.currentState,
                mode: 'absolute',
                preset: null,
                start: stepped.start,
                end: stepped.end,
                live: false
            }
            const res = this.recomputeLocal('step')
            if (res && !res.error) {
                if (stepped.clamped) {
                    this.showClampNotice(stepped.reasons)
                }
                this.persistLocalState()
                this.scheduleClientTimer()
                this.emitIntent('step', { ...this.currentState, applied: true })
            }
        },
        onManualRefresh () {
            if (this.isDisabled) return
            if (this.stateScope === 'shared') {
                this.emitIntent('refresh', this.currentState)
                return
            }
            const res = this.recomputeLocal('refresh')
            if (res && !res.error) {
                this.emitIntent('refresh', this.currentState)
            }
        },
        onSelectRefreshInterval (ms) {
            if (this.stateScope === 'shared') {
                this.emitIntent('user', { ...this.currentState, refreshInterval: ms })
                return
            }
            this.currentState = { ...this.currentState, refreshInterval: ms }
            const res = this.recomputeLocal('user')
            if (res && !res.error) {
                this.persistLocalState()
                this.scheduleClientTimer()
                this.emitIntent('user', this.currentState)
            }
        }
    }
}
</script>
