<template>
    <Teleport to="body">
        <div
            v-if="open"
            ref="popoverEl"
            class="nrdb-tr-overlay nrdb-tr-popover"
            :style="[positionStyle, themeVars]"
            role="dialog"
            aria-label="Select time range"
            @mousedown.stop
        >
            <div class="nrdb-tr-popover-left">
                <h4 class="nrdb-tr-section-title">Absolute time range</h4>

                <div class="nrdb-tr-field-grid">
                    <div class="nrdb-tr-field">
                        <label for="nrdb-tr-from-date">From</label>
                        <div class="nrdb-tr-dt-row">
                            <input
                                id="nrdb-tr-from-date"
                                v-model="draftStartDate"
                                type="date"
                                class="nrdb-tr-input"
                                :max="disallowFuture ? todayDate : undefined"
                            >
                            <input
                                v-model="draftStartTime"
                                type="time"
                                step="1"
                                class="nrdb-tr-input nrdb-tr-input--time"
                                aria-label="Start time"
                            >
                        </div>
                    </div>

                    <div class="nrdb-tr-field">
                        <label for="nrdb-tr-to-date">To</label>
                        <div class="nrdb-tr-dt-row">
                            <input
                                id="nrdb-tr-to-date"
                                v-model="draftEndDate"
                                type="date"
                                class="nrdb-tr-input"
                                :max="disallowFuture ? todayDate : undefined"
                            >
                            <input
                                v-model="draftEndTime"
                                type="time"
                                step="1"
                                class="nrdb-tr-input nrdb-tr-input--time"
                                aria-label="End time"
                            >
                        </div>
                    </div>
                </div>

                <MiniCalendar
                    :start-date="draftStartDate"
                    :end-date="draftEndDate"
                    :today-date="todayDate"
                    :week-start="weekStart"
                    :disallow-future="disallowFuture"
                    @select-range="onCalendarSelect"
                />

                <div v-if="validationError" class="nrdb-tr-alert nrdb-tr-alert--error" role="alert">
                    {{ validationError }}
                </div>
                <div v-else-if="noticeText" class="nrdb-tr-alert nrdb-tr-alert--warning">
                    {{ noticeText }}
                </div>

                <div v-if="allowTimezoneSwitch" class="nrdb-tr-tz-row">
                    <label for="nrdb-tr-tz-select">Timezone</label>
                    <select
                        id="nrdb-tr-tz-select"
                        :value="draftTimezone"
                        class="nrdb-tr-select"
                        @change="onTimezoneChange($event.target.value)"
                    >
                        <option value="local">Browser Local ({{ localTzName }})</option>
                        <option value="UTC">UTC</option>
                        <option
                            v-for="tz in availableTimezones"
                            :key="tz"
                            :value="tz"
                        >
                            {{ tz }}
                        </option>
                    </select>
                </div>

                <div class="nrdb-tr-actions">
                    <button
                        type="button"
                        class="nrdb-tr-action-btn"
                        @click="$emit('close')"
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        class="nrdb-tr-action-btn nrdb-tr-action-btn--primary"
                        :disabled="Boolean(validationError)"
                        @click="applyRange"
                    >
                        Apply time range
                    </button>
                </div>
            </div>

            <div class="nrdb-tr-popover-right">
                <div class="nrdb-tr-presets-header">
                    <h4 class="nrdb-tr-section-title">Quick ranges</h4>
                    <input
                        v-if="presets.length > 8"
                        v-model="presetFilter"
                        type="search"
                        class="nrdb-tr-input"
                        placeholder="Search quick ranges"
                        aria-label="Search quick ranges"
                    >
                </div>

                <div class="nrdb-tr-presets-list">
                    <button
                        v-for="preset in filteredPresets"
                        :key="preset.key"
                        type="button"
                        class="nrdb-tr-preset-btn"
                        :class="{ 'nrdb-tr-preset-btn--active': mode === 'relative' && activePreset === preset.key }"
                        @click="selectPreset(preset.key)"
                    >
                        <span>{{ preset.label }}</span>
                        <span v-if="mode === 'relative' && activePreset === preset.key" aria-hidden="true">&#10003;</span>
                    </button>
                    <div v-if="filteredPresets.length === 0" class="nrdb-tr-preset-empty">
                        No matching ranges
                    </div>
                </div>
            </div>
        </div>
    </Teleport>
</template>

<script>
import timeMath from '../../lib/time-math.js'
import MiniCalendar from './MiniCalendar.vue'

export default {
    name: 'RangePopover',
    components: { MiniCalendar },
    props: {
        open: { type: Boolean, default: false },
        anchorEl: { type: Object, default: null },
        startMs: { type: Number, required: true },
        endMs: { type: Number, required: true },
        mode: { type: String, default: 'relative' },
        activePreset: { type: String, default: null },
        presets: { type: Array, default: () => [] },
        timezone: { type: String, default: 'local' },
        resolvedTimezone: { type: String, default: 'UTC' },
        allowTimezoneSwitch: { type: Boolean, default: true },
        weekStart: { type: Number, default: 1 },
        maxRangeMs: { type: Number, default: null },
        disallowFuture: { type: Boolean, default: true },
        clampNotice: { type: String, default: '' }
    },
    emits: ['close', 'apply', 'select-preset', 'change-timezone'],
    data () {
        return {
            draftStartDate: '',
            draftStartTime: '00:00:00',
            draftEndDate: '',
            draftEndTime: '23:59:59',
            draftTimezone: 'local',
            presetFilter: '',
            positionStyle: { top: '48px', left: '8px' },
            themeVars: {}
        }
    },
    computed: {
        localTzName () {
            return timeMath.getSystemTimeZone()
        },
        effectiveTz () {
            return timeMath.resolveTimeZone(this.draftTimezone).timezone
        },
        availableTimezones () {
            const set = new Set(timeMath.COMMON_TIMEZONES.filter((z) => z !== 'UTC'))
            if (this.resolvedTimezone && this.resolvedTimezone !== 'UTC') {
                set.add(this.resolvedTimezone)
            }
            if (this.timezone && this.timezone !== 'local' && this.timezone !== 'UTC') {
                set.add(this.timezone)
            }
            return Array.from(set)
        },
        todayDate () {
            return timeMath.formatDateInput(Date.now(), this.effectiveTz)
        },
        filteredPresets () {
            const q = this.presetFilter.trim().toLowerCase()
            if (!q) return this.presets
            return this.presets.filter((p) =>
                p.label.toLowerCase().includes(q) || p.key.toLowerCase().includes(q)
            )
        },
        draftTimestamps () {
            const start = timeMath.parseLocalDateTimeInput(this.draftStartDate, this.draftStartTime, this.effectiveTz)
            const end = timeMath.parseLocalDateTimeInput(this.draftEndDate, this.draftEndTime, this.effectiveTz)
            return { start, end }
        },
        validationError () {
            const { start, end } = this.draftTimestamps
            if (start === null || end === null) {
                return 'Enter valid start and end dates/times.'
            }
            if (start > end) {
                return 'Start time must be before or equal to end time.'
            }
            return ''
        },
        noticeText () {
            const { start, end } = this.draftTimestamps
            if (start !== null && end !== null) {
                if (this.maxRangeMs && (end - start) > this.maxRangeMs) {
                    return `Range exceeds max limit (${timeMath.formatDurationLabel(this.maxRangeMs)}); start will be clamped on apply.`
                }
                if (this.disallowFuture && end > Date.now()) {
                    return 'End time is in the future and will be clamped to now.'
                }
            }
            return this.clampNotice
        }
    },
    watch: {
        open (isOpen) {
            if (isOpen) {
                this.syncDraftFromProps()
                this.syncThemeVars()
                this.presetFilter = ''
                this.$nextTick(() => {
                    this.updatePosition()
                    window.addEventListener('resize', this.updatePosition, { passive: true })
                    window.addEventListener('scroll', this.updatePosition, { passive: true, capture: true })
                    document.addEventListener('mousedown', this.onOutsideClick, true)
                    document.addEventListener('keydown', this.onKeydown)
                })
            } else {
                this.teardownListeners()
            }
        }
    },
    beforeUnmount () {
        this.teardownListeners()
    },
    methods: {
        teardownListeners () {
            window.removeEventListener('resize', this.updatePosition)
            window.removeEventListener('scroll', this.updatePosition, { capture: true })
            document.removeEventListener('mousedown', this.onOutsideClick, true)
            document.removeEventListener('keydown', this.onKeydown)
        },
        syncDraftFromProps () {
            this.draftTimezone = this.timezone || 'local'
            const tz = timeMath.resolveTimeZone(this.draftTimezone).timezone
            this.draftStartDate = timeMath.formatDateInput(this.startMs, tz)
            this.draftStartTime = timeMath.formatTimeInput(this.startMs, tz)
            this.draftEndDate = timeMath.formatDateInput(this.endMs, tz)
            this.draftEndTime = timeMath.formatTimeInput(this.endMs, tz)
        },
        syncThemeVars () {
            const props = [
                '--v-theme-surface',
                '--v-theme-background',
                '--v-theme-on-surface',
                '--v-theme-primary',
                '--v-theme-on-primary',
                '--v-theme-error',
                '--v-theme-warning',
                '--v-theme-success',
                '--v-border-color',
                '--v-border-opacity',
                'color-scheme'
            ]
            const next = {}
            const sourceEl = (this.anchorEl && typeof window !== 'undefined')
                ? this.anchorEl
                : (typeof document !== 'undefined' ? document.documentElement : null)
            if (sourceEl && typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
                const computed = window.getComputedStyle(sourceEl)
                for (const prop of props) {
                    const val = computed.getPropertyValue(prop)
                    if (val && val.trim()) {
                        next[prop] = val.trim()
                    }
                }
            }
            this.themeVars = next
        },
        updatePosition () {
            if (!this.open || !this.anchorEl) return
            this.syncThemeVars()
            const rect = this.anchorEl.getBoundingClientRect()
            const margin = 8
            const vw = window.innerWidth
            const vh = window.innerHeight
            const popEl = this.$refs.popoverEl
            const popW = popEl ? popEl.offsetWidth : Math.min(580, vw - margin * 2)
            const popH = popEl ? popEl.offsetHeight : 420

            let left = rect.right - popW
            if (left + popW > vw - margin) left = vw - popW - margin
            if (left < margin) left = margin

            let top = rect.bottom + 6
            if (top + popH > vh - margin) {
                const aboveTop = rect.top - popH - 6
                top = aboveTop >= margin ? aboveTop : Math.max(margin, vh - popH - margin)
            }

            this.positionStyle = {
                top: `${Math.round(top)}px`,
                left: `${Math.round(left)}px`
            }
        },
        onOutsideClick (evt) {
            const pop = this.$refs.popoverEl
            if (!pop) return
            if (pop.contains(evt.target)) return
            if (this.anchorEl && this.anchorEl.contains(evt.target)) return
            this.$emit('close')
        },
        onKeydown (evt) {
            if (evt.key === 'Escape') {
                this.$emit('close')
            }
        },
        onCalendarSelect ({ startDate, endDate }) {
            this.draftStartDate = startDate
            this.draftEndDate = endDate
            this.draftStartTime = '00:00:00'
            const isToday = this.disallowFuture && endDate === this.todayDate
            this.draftEndTime = isToday
                ? timeMath.formatTimeInput(Date.now(), this.effectiveTz)
                : '23:59:59'
        },
        onTimezoneChange (tz) {
            const prevTimestamps = this.draftTimestamps
            this.draftTimezone = tz
            const nextTz = timeMath.resolveTimeZone(tz).timezone
            if (prevTimestamps.start !== null && prevTimestamps.end !== null) {
                this.draftStartDate = timeMath.formatDateInput(prevTimestamps.start, nextTz)
                this.draftStartTime = timeMath.formatTimeInput(prevTimestamps.start, nextTz)
                this.draftEndDate = timeMath.formatDateInput(prevTimestamps.end, nextTz)
                this.draftEndTime = timeMath.formatTimeInput(prevTimestamps.end, nextTz)
            }
            this.$emit('change-timezone', tz)
        },
        selectPreset (key) {
            this.$emit('select-preset', key)
            this.$emit('close')
        },
        applyRange () {
            if (this.validationError) return
            const { start, end } = this.draftTimestamps
            this.$emit('apply', {
                start,
                end,
                timezone: this.draftTimezone
            })
            this.$emit('close')
        }
    }
}
</script>
