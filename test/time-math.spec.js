'use strict'

const { describe, it } = require('node:test')
const assert = require('node:assert/strict')
const timeMath = require('../lib/time-math.js')

describe('time-math: durations & rolling presets', () => {
    it('parses valid durations and rejects invalid ones', () => {
        assert.equal(timeMath.parseDuration('5m'), 5 * 60 * 1000)
        assert.equal(timeMath.parseDuration('45m'), 45 * 60 * 1000)
        assert.equal(timeMath.parseDuration('2w'), 14 * 24 * 60 * 60 * 1000)
        assert.equal(timeMath.parseDuration('1500ms'), 1500)
        assert.equal(timeMath.parseDuration(30000), 30000)
        assert.equal(timeMath.parseDuration(0), null)
        assert.equal(timeMath.parseDuration(-100), null)
        assert.equal(timeMath.parseDuration('invalid'), null)
        assert.equal(timeMath.parseDuration(''), null)
    })

    it('validates rolling preset keys including custom values', () => {
        assert.equal(timeMath.isRollingPreset('5m'), 5 * 60 * 1000)
        assert.equal(timeMath.isRollingPreset('1h'), 3600 * 1000)
        assert.equal(timeMath.isRollingPreset('7d'), 7 * 86400 * 1000)
        assert.equal(timeMath.isRollingPreset('45m'), 45 * 60 * 1000)
        assert.equal(timeMath.isRollingPreset('0m'), null)
        assert.equal(timeMath.isRollingPreset('1y'), null)
        assert.equal(timeMath.isRollingPreset('today'), null)
        assert.equal(timeMath.isValidPresetKey('45m'), true)
        assert.equal(timeMath.isValidPresetKey('today'), true)
        assert.equal(timeMath.isValidPresetKey('bogus'), false)
    })

    it('sanitizes refresh intervals with 1000ms floor and 0 as Off', () => {
        assert.equal(timeMath.sanitizeRefreshInterval(0), 0)
        assert.equal(timeMath.sanitizeRefreshInterval('0'), 0)
        assert.equal(timeMath.sanitizeRefreshInterval('off'), 0)
        assert.equal(timeMath.sanitizeRefreshInterval(false), 0)
        assert.equal(timeMath.sanitizeRefreshInterval(null), 0)
        assert.equal(timeMath.sanitizeRefreshInterval(500), 1000)
        assert.equal(timeMath.sanitizeRefreshInterval('200ms'), 1000)
        assert.equal(timeMath.sanitizeRefreshInterval('10s'), 10000)
        assert.equal(timeMath.sanitizeRefreshInterval('5m'), 300000)
        assert.equal(timeMath.sanitizeRefreshInterval(-5), null)
        assert.equal(timeMath.sanitizeRefreshInterval('nope'), null)
    })

    it('formats duration labels cleanly', () => {
        assert.equal(timeMath.formatDurationLabel(0), 'Off')
        assert.equal(timeMath.formatDurationLabel(5000), '5s')
        assert.equal(timeMath.formatDurationLabel(60000), '1m')
        assert.equal(timeMath.formatDurationLabel(3600000), '1h')
        assert.equal(timeMath.formatDurationLabel(86400000), '1d')
        assert.equal(timeMath.formatDurationLabel(604800000), '1w')
    })
})

describe('time-math: calendar presets & DST accuracy', () => {
    it('resolves today, thisWeek (Mon vs Sun), lastWeek, thisMonth, lastMonth in UTC', () => {
        // Wednesday, 2026-12-23T15:30:00Z
        const now = Date.parse('2026-12-23T15:30:00.000Z')

        const today = timeMath.resolvePreset('today', { now, timeZone: 'UTC' })
        assert.equal(new Date(today.start).toISOString(), '2026-12-23T00:00:00.000Z')
        assert.equal(today.end, now)
        assert.equal(today.isLiveEligible, true)

        const thisWeekMon = timeMath.resolvePreset('thisWeek', { now, timeZone: 'UTC', weekStart: 1 })
        assert.equal(new Date(thisWeekMon.start).toISOString(), '2026-12-21T00:00:00.000Z') // Monday

        const thisWeekSun = timeMath.resolvePreset('thisWeek', { now, timeZone: 'UTC', weekStart: 0 })
        assert.equal(new Date(thisWeekSun.start).toISOString(), '2026-12-20T00:00:00.000Z') // Sunday

        const lastWeekMon = timeMath.resolvePreset('lastWeek', { now, timeZone: 'UTC', weekStart: 1 })
        assert.equal(new Date(lastWeekMon.start).toISOString(), '2026-12-14T00:00:00.000Z')
        assert.equal(new Date(lastWeekMon.end).toISOString(), '2026-12-21T00:00:00.000Z')
        assert.equal(lastWeekMon.isLiveEligible, false)

        const thisMonth = timeMath.resolvePreset('thisMonth', { now, timeZone: 'UTC' })
        assert.equal(new Date(thisMonth.start).toISOString(), '2026-12-01T00:00:00.000Z')
        assert.equal(thisMonth.end, now)

        const lastMonth = timeMath.resolvePreset('lastMonth', { now, timeZone: 'UTC' })
        assert.equal(new Date(lastMonth.start).toISOString(), '2026-11-01T00:00:00.000Z')
        assert.equal(new Date(lastMonth.end).toISOString(), '2026-12-01T00:00:00.000Z')
    })

    it('handles January -> December year rollover for lastMonth', () => {
        const now = Date.parse('2026-01-15T10:00:00.000Z')
        const lastMonth = timeMath.resolvePreset('lastMonth', { now, timeZone: 'UTC' })
        assert.equal(new Date(lastMonth.start).toISOString(), '2025-12-01T00:00:00.000Z')
        assert.equal(new Date(lastMonth.end).toISOString(), '2026-01-01T00:00:00.000Z')
    })

    it('resolves exact 23-hour spring-forward DST day in America/Chicago (2026-03-08)', () => {
        const now = Date.parse('2026-03-09T15:00:00.000Z')
        const res = timeMath.buildNormalizedPayload(
            { mode: 'relative', preset: 'yesterday', timezone: 'America/Chicago', refreshInterval: 10000 },
            { now, trigger: 'user' }
        )
        assert.equal(res.error, undefined)
        assert.equal(res.payload.durationMs, 23 * 3600 * 1000)
        assert.equal(res.payload.startLocal, '2026-03-08T00:00:00-06:00')
        assert.equal(res.payload.endLocal, '2026-03-09T00:00:00-05:00')
        assert.equal(res.payload.offset, '-05:00')
        assert.equal(res.payload.live, false)
    })

    it('resolves exact 25-hour fall-back DST day in America/Chicago (2026-11-01)', () => {
        const now = Date.parse('2026-11-02T15:00:00.000Z')
        const res = timeMath.buildNormalizedPayload(
            { mode: 'relative', preset: 'yesterday', timezone: 'America/Chicago', refreshInterval: 10000 },
            { now, trigger: 'user' }
        )
        assert.equal(res.error, undefined)
        assert.equal(res.payload.durationMs, 25 * 3600 * 1000)
        assert.equal(res.payload.startLocal, '2026-11-01T00:00:00-05:00')
        assert.equal(res.payload.endLocal, '2026-11-02T00:00:00-06:00')
        assert.equal(res.payload.offset, '-06:00')
        assert.equal(res.payload.live, false)
    })

    it('resolves exact 23h and 25h DST days in Europe/London', () => {
        // Spring forward: 2026-03-29
        const springNow = Date.parse('2026-03-30T12:00:00.000Z')
        const spring = timeMath.buildNormalizedPayload(
            { mode: 'relative', preset: 'yesterday', timezone: 'Europe/London', refreshInterval: 0 },
            { now: springNow }
        )
        assert.equal(spring.payload.durationMs, 23 * 3600 * 1000)
        assert.equal(spring.payload.startLocal, '2026-03-29T00:00:00+00:00')
        assert.equal(spring.payload.endLocal, '2026-03-30T00:00:00+01:00')

        // Fall back: 2026-10-25
        const fallNow = Date.parse('2026-10-26T12:00:00.000Z')
        const fall = timeMath.buildNormalizedPayload(
            { mode: 'relative', preset: 'yesterday', timezone: 'Europe/London', refreshInterval: 0 },
            { now: fallNow }
        )
        assert.equal(fall.payload.durationMs, 25 * 3600 * 1000)
        assert.equal(fall.payload.startLocal, '2026-10-25T00:00:00+01:00')
        assert.equal(fall.payload.endLocal, '2026-10-26T00:00:00+00:00')
    })

    it('handles half-hour offset timezone Asia/Kolkata (+05:30)', () => {
        const now = Date.parse('2026-12-21T10:00:00.000Z') // 15:30 IST
        const res = timeMath.buildNormalizedPayload(
            { mode: 'relative', preset: 'today', timezone: 'Asia/Kolkata', refreshInterval: 5000 },
            { now }
        )
        assert.equal(res.error, undefined)
        assert.equal(res.payload.startISO, '2026-12-20T18:30:00.000Z')
        assert.equal(res.payload.startLocal, '2026-12-21T00:00:00+05:30')
        assert.equal(res.payload.offset, '+05:30')
        assert.equal(res.payload.live, true)

        const roundTrip = timeMath.parseLocalDateTimeInput('2026-12-21', '00:00:00', 'Asia/Kolkata')
        assert.equal(roundTrip, res.payload.start)
    })
})

describe('time-math: stepping, clamping & validation', () => {
    it('steps backward from relative window into paused absolute window', () => {
        const now = Date.parse('2026-12-21T17:00:00.000Z')
        const current = timeMath.buildNormalizedPayload(
            { mode: 'relative', preset: '1h', timezone: 'UTC', refreshInterval: 10000 },
            { now }
        )
        assert.equal(current.payload.live, true)

        const stepped = timeMath.stepRange(current.payload, -1, { now, disallowFuture: true })
        assert.equal(stepped.mode, 'absolute')
        assert.equal(stepped.preset, null)
        assert.equal(stepped.live, false)
        assert.equal(stepped.end, Date.parse('2026-12-21T16:00:00.000Z'))
        assert.equal(stepped.start, Date.parse('2026-12-21T15:00:00.000Z'))
        assert.equal(stepped.clamped, false)
    })

    it('clamps forward step to now when disallowFuture is enabled', () => {
        const now = Date.parse('2026-12-21T17:00:00.000Z')
        const current = {
            start: Date.parse('2026-12-21T15:30:00.000Z'),
            end: Date.parse('2026-12-21T16:30:00.000Z')
        }
        const stepped = timeMath.stepRange(current, 1, { now, disallowFuture: true })
        assert.equal(stepped.clamped, true)
        assert.deepEqual(stepped.reasons, ['future'])
        assert.equal(stepped.end, now)
        assert.equal(stepped.start, now - 3600 * 1000)
    })

    it('clamps ranges exceeding maxRange and rejects start > end', () => {
        const now = Date.parse('2026-12-21T17:00:00.000Z')
        const maxRangeMs = 7 * 86400 * 1000
        const tooWide = timeMath.buildNormalizedPayload(
            {
                mode: 'absolute',
                start: now - 30 * 86400 * 1000,
                end: now,
                timezone: 'UTC',
                refreshInterval: 0
            },
            { now, maxRangeMs, disallowFuture: true }
        )
        assert.equal(tooWide.clamped, true)
        assert.deepEqual(tooWide.reasons, ['maxRange'])
        assert.equal(tooWide.payload.durationMs, maxRangeMs)
        assert.equal(tooWide.payload.start, now - maxRangeMs)

        const inverted = timeMath.buildNormalizedPayload(
            { mode: 'absolute', start: now, end: now - 1000, timezone: 'UTC' },
            { now }
        )
        assert.match(inverted.error, /before or equal/i)
    })

    it('rejects invalid IANA timezones cleanly', () => {
        const res = timeMath.buildNormalizedPayload(
            { mode: 'relative', preset: '1h', timezone: 'Mars/Olympus_Mons' },
            { now: Date.now() }
        )
        assert.match(res.error, /Invalid timezone/i)
    })
})
