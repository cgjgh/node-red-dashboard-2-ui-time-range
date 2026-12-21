import { describe, it, afterEach, vi } from 'vitest'
import assert from 'node:assert/strict'
import { mount } from '@vue/test-utils'
import { mountD2Widget } from '@cgjgh/node-red-dashboard-2-test-kit/vue'
import MiniCalendar from '../ui/components/MiniCalendar.vue'
import RangePopover from '../ui/components/RangePopover.vue'
import RefreshMenu from '../ui/components/RefreshMenu.vue'
import UITimeRange from '../ui/components/UITimeRange.vue'

let activeHandles = []

afterEach(() => {
    for (const h of activeHandles) {
        h.unmount()
    }
    activeHandles = []
    vi.useRealTimers()
    localStorage.clear()
})

describe('MiniCalendar.vue', () => {
    it('renders weekday headers for Monday/Sunday start and disables future dates', () => {
        const mon = mount(MiniCalendar, {
            props: {
                startDate: '2026-12-10',
                endDate: '2026-12-15',
                todayDate: '2026-12-21',
                weekStart: 1,
                disallowFuture: true
            }
        })
        assert.equal(mon.findAll('.nrdb-tr-cal-dow')[0].text(), 'Mo')
        const futureBtn = mon.find('button[aria-label="2026-12-22"]')
        assert.equal(futureBtn.attributes('disabled'), '')
        mon.unmount()

        const sun = mount(MiniCalendar, {
            props: {
                startDate: '2026-12-10',
                endDate: '2026-12-15',
                todayDate: '2026-12-21',
                weekStart: 0,
                disallowFuture: false
            }
        })
        assert.equal(sun.findAll('.nrdb-tr-cal-dow')[0].text(), 'Su')
        assert.equal(sun.find('button[aria-label="2026-12-22"]').attributes('disabled'), undefined)
        sun.unmount()
    })

    it('emits normalized select-range when clicking two dates in reverse order', async () => {
        const wrapper = mount(MiniCalendar, {
            props: {
                startDate: '2026-12-01',
                endDate: '2026-12-05',
                todayDate: '2026-12-21',
                weekStart: 1,
                disallowFuture: true
            }
        })
        await wrapper.find('button[aria-label="2026-12-18"]').trigger('click')
        await wrapper.find('button[aria-label="2026-12-12"]').trigger('click')
        const emitted = wrapper.emitted('select-range')
        assert.equal(emitted.length, 1)
        assert.deepEqual(emitted[0][0], { startDate: '2026-12-12', endDate: '2026-12-18' })
        wrapper.unmount()
    })
})

describe('RangePopover.vue', () => {
    it('filters quick presets, emits select-preset + close, and validates start > end', async () => {
        const now = Date.parse('2026-12-21T18:00:00.000Z')
        const anchor = document.createElement('div')
        document.body.appendChild(anchor)

        const presets = [
            { key: '5m', label: 'Last 5 minutes' },
            { key: '15m', label: 'Last 15 minutes' },
            { key: '1h', label: 'Last 1 hour' },
            { key: '6h', label: 'Last 6 hours' },
            { key: '12h', label: 'Last 12 hours' },
            { key: '24h', label: 'Last 24 hours' },
            { key: '7d', label: 'Last 7 days' },
            { key: 'today', label: 'Today' },
            { key: 'yesterday', label: 'Yesterday' }
        ]

        const wrapper = mount(RangePopover, {
            props: {
                open: false,
                anchorEl: anchor,
                startMs: now - 3600000,
                endMs: now,
                mode: 'relative',
                activePreset: '1h',
                presets,
                timezone: 'UTC',
                resolvedTimezone: 'UTC',
                maxRangeMs: 7 * 86400 * 1000,
                disallowFuture: true
            }
        })

        await wrapper.setProps({ open: true })
        await wrapper.vm.$nextTick()

        const search = document.body.querySelector('input[type="search"]')
        assert.ok(search, 'Search input should appear when presets.length > 8')

        const yesterdayBtn = Array.from(document.body.querySelectorAll('.nrdb-tr-preset-btn'))
            .find((b) => b.textContent.includes('Yesterday'))
        yesterdayBtn.click()
        assert.equal(wrapper.emitted('select-preset')[0][0], 'yesterday')
        assert.equal(wrapper.emitted('close').length, 1)

        // Invert dates and verify Apply is disabled
        wrapper.vm.draftStartDate = '2026-12-21'
        wrapper.vm.draftEndDate = '2026-12-10'
        await wrapper.vm.$nextTick()
        const alertEl = document.body.querySelector('.nrdb-tr-alert--error')
        assert.ok(alertEl)
        const applyBtn = document.body.querySelector('.nrdb-tr-action-btn--primary')
        assert.equal(applyBtn.disabled, true)

        // Wide range triggers maxRange notice
        wrapper.vm.draftStartDate = '2026-11-01'
        wrapper.vm.draftEndDate = '2026-12-21'
        await wrapper.vm.$nextTick()
        assert.match(document.body.querySelector('.nrdb-tr-alert--warning').textContent, /max limit/i)

        wrapper.unmount()
        anchor.remove()
    })

    it('inherits --v-theme-surface and color-scheme from anchorEl onto teleported popover', async () => {
        const now = Date.parse('2026-12-21T18:00:00.000Z')
        const anchor = document.createElement('div')
        anchor.style.setProperty('--v-theme-surface', '30, 34, 42')
        anchor.style.setProperty('color-scheme', 'dark')
        document.body.appendChild(anchor)

        const wrapper = mount(RangePopover, {
            props: {
                open: false,
                anchorEl: anchor,
                startMs: now - 3600000,
                endMs: now,
                presets: [{ key: '1h', label: 'Last 1 hour' }],
                timezone: 'UTC',
                resolvedTimezone: 'UTC'
            }
        })

        await wrapper.setProps({ open: true })
        await wrapper.vm.$nextTick()

        const pop = document.body.querySelector('.nrdb-tr-popover')
        assert.ok(pop, 'Popover should be teleported to body')
        assert.equal(pop.style.getPropertyValue('--v-theme-surface').trim(), '30, 34, 42')
        assert.equal(pop.style.getPropertyValue('color-scheme').trim(), 'dark')

        wrapper.unmount()
        anchor.remove()
    })
})

describe('RefreshMenu.vue', () => {
    it('emits refresh and select-interval and reflects live vs paused state', async () => {
        const wrapper = mount(RefreshMenu, {
            props: {
                refreshInterval: 10000,
                intervals: [0, 5000, 10000, 30000],
                live: true,
                disabled: false
            }
        })
        assert.ok(wrapper.find('.nrdb-tr-live-dot--pulse').exists())

        await wrapper.find('button[aria-label="Refresh now"]').trigger('click')
        assert.equal(wrapper.emitted('refresh').length, 1)

        await wrapper.setProps({ live: false })
        assert.ok(wrapper.find('.nrdb-tr-live-dot--paused').exists())

        await wrapper.find('button[aria-haspopup="menu"]').trigger('click')
        await wrapper.vm.$nextTick()
        const fiveSecBtn = Array.from(document.body.querySelectorAll('.nrdb-tr-menu-item'))
            .find((b) => b.textContent.includes('5s'))
        fiveSecBtn.click()
        assert.equal(wrapper.emitted('select-interval')[0][0], 5000)

        wrapper.unmount()
    })
})

describe('UITimeRange.vue via mountD2Widget', () => {
    it('emits init action on mount and teleports into #app-bar-actions in header mode', async () => {
        const h = mountD2Widget(UITimeRange, {
            id: 'tr-header-1',
            headerTarget: true,
            props: {
                placement: 'header',
                stateScope: 'client',
                defaultPreset: '1h',
                timezone: 'UTC'
            }
        })
        activeHandles.push(h)
        await h.wrapper.vm.$nextTick()
        await new Promise((r) => setTimeout(r, 20))

        assert.ok(h.headerTargetEl.querySelector('.nrdb-tr-toolbar--header'), 'Toolbar should teleport to #app-bar-actions')
        assert.ok(h.actions().length >= 1)
        assert.equal(h.actions()[0].args[1].payload.intent, 'init')
    })

    it('falls back cleanly to in-group rendering when #app-bar-actions is absent', async () => {
        const h = mountD2Widget(UITimeRange, {
            id: 'tr-fallback-1',
            headerTarget: false,
            props: {
                placement: 'header',
                stateScope: 'client',
                defaultPreset: '1h',
                timezone: 'UTC'
            }
        })
        activeHandles.push(h)
        await h.wrapper.vm.$nextTick()
        await new Promise((r) => setTimeout(r, 20))

        assert.ok(h.wrapper.find('.nrdb-tr-toolbar').exists())
        assert.equal(h.wrapper.find('.nrdb-tr-host--teleported').exists(), false)
    })

    it('pauses client refresh timer on disable and socket disconnect, and resumes on reconnect', async () => {
        vi.useFakeTimers()
        const h = mountD2Widget(UITimeRange, {
            id: 'tr-timer-1',
            props: {
                stateScope: 'client',
                defaultPreset: '1h',
                defaultRefresh: 5000,
                timezone: 'UTC'
            }
        })
        activeHandles.push(h)

        const initialCount = h.actions().length
        vi.advanceTimersByTime(5000)
        assert.equal(h.actions().length, initialCount + 1)
        assert.equal(h.actions().at(-1).args[1].payload.intent, 'refresh')

        // Disable pauses timer
        h.setEnabled(false)
        await h.wrapper.vm.$nextTick()
        vi.advanceTimersByTime(15000)
        assert.equal(h.actions().length, initialCount + 1)

        // Re-enable resumes timer
        h.setEnabled(true)
        await h.wrapper.vm.$nextTick()
        vi.advanceTimersByTime(5000)
        assert.equal(h.actions().length, initialCount + 2)

        // Socket disconnect pauses timer
        h.socket.triggerDisconnect()
        vi.advanceTimersByTime(15000)
        assert.equal(h.actions().length, initialCount + 2)

        // Reconnect resumes timer
        h.socket.triggerConnect()
        vi.advanceTimersByTime(5000)
        assert.equal(h.actions().length, initialCount + 3)

        // _sync clamp message shows notice pill
        h.pushMsg({
            payload: {
                _sync: true,
                clamped: true,
                reasons: ['maxRange']
            }
        })
        await h.wrapper.vm.$nextTick()
        assert.ok(h.wrapper.find('.nrdb-tr-notice-pill').exists())
    })
})
