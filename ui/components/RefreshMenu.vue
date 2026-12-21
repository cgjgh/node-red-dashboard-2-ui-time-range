<template>
    <div ref="rootEl" class="nrdb-tr-group">
        <button
            type="button"
            class="nrdb-tr-btn"
            :disabled="disabled"
            aria-label="Refresh now"
            title="Refresh now"
            @click="triggerRefresh"
        >
            <svg
                class="nrdb-tr-icon"
                :class="{ 'nrdb-tr-spin': spinning }"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
            >
                <path d="M21 12a9 9 0 1 1-2.64-6.36" />
                <polyline points="21 3 21 9 15 9" />
            </svg>
        </button>

        <div class="nrdb-tr-divider" aria-hidden="true" />

        <button
            type="button"
            class="nrdb-tr-btn"
            :disabled="disabled"
            :aria-expanded="menuOpen"
            aria-haspopup="menu"
            :aria-label="`Auto-refresh interval: ${currentLabel}`"
            :title="statusTitle"
            @click="toggleMenu"
        >
            <span
                v-if="refreshInterval >= 1000"
                class="nrdb-tr-live-dot"
                :class="{
                    'nrdb-tr-live-dot--pulse': live && !disabled,
                    'nrdb-tr-live-dot--paused': !live
                }"
                aria-hidden="true"
            />
            <span>{{ currentLabel }}</span>
            <svg
                class="nrdb-tr-chevron"
                :class="{ 'nrdb-tr-chevron--open': menuOpen }"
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

        <Teleport to="body">
            <div
                v-if="menuOpen"
                ref="menuEl"
                class="nrdb-tr-overlay nrdb-tr-refresh-menu"
                :style="[menuStyle, themeVars]"
                role="menu"
                aria-label="Auto-refresh intervals"
                @mousedown.stop
            >
                <button
                    v-for="ms in intervals"
                    :key="ms"
                    type="button"
                    role="menuitemradio"
                    :aria-checked="refreshInterval === ms"
                    class="nrdb-tr-menu-item"
                    :class="{ 'nrdb-tr-menu-item--active': refreshInterval === ms }"
                    @click="selectInterval(ms)"
                >
                    <span>{{ formatLabel(ms) }}</span>
                    <span v-if="refreshInterval === ms" aria-hidden="true">&#10003;</span>
                </button>
            </div>
        </Teleport>
    </div>
</template>

<script>
import timeMath from '../../lib/time-math.js'

export default {
    name: 'RefreshMenu',
    props: {
        refreshInterval: { type: Number, default: 0 },
        intervals: { type: Array, default: () => timeMath.DEFAULT_REFRESH_INTERVALS },
        live: { type: Boolean, default: false },
        disabled: { type: Boolean, default: false }
    },
    emits: ['refresh', 'select-interval'],
    data () {
        return {
            menuOpen: false,
            spinning: false,
            spinTimer: null,
            menuStyle: { top: '48px', left: '8px' },
            themeVars: {}
        }
    },
    computed: {
        currentLabel () {
            return this.formatLabel(this.refreshInterval)
        },
        statusTitle () {
            if (!this.refreshInterval) return 'Auto-refresh off'
            if (this.live) return `Auto-refreshing every ${this.currentLabel}`
            return `Auto-refresh paused on historical range (${this.currentLabel})`
        }
    },
    watch: {
        disabled (val) {
            if (val) this.closeMenu()
        }
    },
    beforeUnmount () {
        this.teardownListeners()
        if (this.spinTimer) clearTimeout(this.spinTimer)
    },
    methods: {
        formatLabel (ms) {
            return timeMath.formatDurationLabel(ms)
        },
        triggerRefresh () {
            if (this.disabled) return
            this.spinning = false
            this.$nextTick(() => {
                this.spinning = true
                if (this.spinTimer) clearTimeout(this.spinTimer)
                this.spinTimer = setTimeout(() => {
                    this.spinning = false
                }, 580)
            })
            this.$emit('refresh')
        },
        toggleMenu () {
            if (this.menuOpen) {
                this.closeMenu()
            } else {
                this.syncThemeVars()
                this.menuOpen = true
                this.$nextTick(() => {
                    this.updateMenuPosition()
                    window.addEventListener('resize', this.updateMenuPosition, { passive: true })
                    window.addEventListener('scroll', this.updateMenuPosition, { passive: true, capture: true })
                    document.addEventListener('mousedown', this.onOutsideClick, true)
                    document.addEventListener('keydown', this.onKeydown)
                })
            }
        },
        closeMenu () {
            this.menuOpen = false
            this.teardownListeners()
        },
        teardownListeners () {
            window.removeEventListener('resize', this.updateMenuPosition)
            window.removeEventListener('scroll', this.updateMenuPosition, { capture: true })
            document.removeEventListener('mousedown', this.onOutsideClick, true)
            document.removeEventListener('keydown', this.onKeydown)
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
            const sourceEl = (this.$refs.rootEl && typeof window !== 'undefined')
                ? this.$refs.rootEl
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
        updateMenuPosition () {
            const root = this.$refs.rootEl
            if (!root) return
            this.syncThemeVars()
            const rect = root.getBoundingClientRect()
            const menuEl = this.$refs.menuEl
            const menuW = menuEl ? menuEl.offsetWidth : 112
            const menuH = menuEl ? menuEl.offsetHeight : 200
            const margin = 8
            let left = rect.right - menuW
            if (left < margin) left = margin
            if (left + menuW > window.innerWidth - margin) left = window.innerWidth - menuW - margin

            let top = rect.bottom + 6
            if (top + menuH > window.innerHeight - margin) {
                top = Math.max(margin, rect.top - menuH - 6)
            }
            this.menuStyle = {
                top: `${Math.round(top)}px`,
                left: `${Math.round(left)}px`
            }
        },
        onOutsideClick (evt) {
            const menu = this.$refs.menuEl
            const root = this.$refs.rootEl
            if (menu && menu.contains(evt.target)) return
            if (root && root.contains(evt.target)) return
            this.closeMenu()
        },
        onKeydown (evt) {
            if (evt.key === 'Escape') this.closeMenu()
        },
        selectInterval (ms) {
            this.$emit('select-interval', ms)
            this.closeMenu()
        }
    }
}
</script>
