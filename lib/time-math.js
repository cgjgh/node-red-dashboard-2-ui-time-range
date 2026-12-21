'use strict'

const MIN_REFRESH_MS = 1000

const UNIT_MS = {
    ms: 1,
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
    w: 7 * 24 * 60 * 60 * 1000
}

const DEFAULT_PRESETS = [
    { key: '5m', label: 'Last 5 minutes' },
    { key: '15m', label: 'Last 15 minutes' },
    { key: '30m', label: 'Last 30 minutes' },
    { key: '1h', label: 'Last 1 hour' },
    { key: '3h', label: 'Last 3 hours' },
    { key: '6h', label: 'Last 6 hours' },
    { key: '12h', label: 'Last 12 hours' },
    { key: '24h', label: 'Last 24 hours' },
    { key: '2d', label: 'Last 2 days' },
    { key: '7d', label: 'Last 7 days' },
    { key: '30d', label: 'Last 30 days' },
    { key: 'today', label: 'Today' },
    { key: 'yesterday', label: 'Yesterday' },
    { key: 'thisWeek', label: 'This week' },
    { key: 'lastWeek', label: 'Last week' },
    { key: 'thisMonth', label: 'This month' },
    { key: 'lastMonth', label: 'Last month' }
]

const DEFAULT_REFRESH_INTERVALS = [0, 5000, 10000, 30000, 60000, 300000]

const CALENDAR_PRESET_KEYS = [
    'today',
    'yesterday',
    'thisWeek',
    'lastWeek',
    'thisMonth',
    'lastMonth'
]

const CURRENT_PERIOD_PRESETS = ['today', 'thisWeek', 'thisMonth']

const DEFAULT_CALENDAR_LABELS = {
    today: 'Today',
    yesterday: 'Yesterday',
    thisWeek: 'This week',
    lastWeek: 'Last week',
    thisMonth: 'This month',
    lastMonth: 'Last month'
}

const COMMON_TIMEZONES = [
    'UTC',
    'America/New_York',
    'America/Chicago',
    'America/Denver',
    'America/Los_Angeles',
    'America/Toronto',
    'America/Sao_Paulo',
    'Europe/London',
    'Europe/Paris',
    'Europe/Berlin',
    'Europe/Zurich',
    'Europe/Stockholm',
    'Africa/Johannesburg',
    'Asia/Dubai',
    'Asia/Kolkata',
    'Asia/Bangkok',
    'Asia/Singapore',
    'Asia/Shanghai',
    'Asia/Tokyo',
    'Australia/Sydney',
    'Pacific/Auckland'
]

const WEEKDAY_MAP = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6
}

const ROLLING_RE = /^([1-9]\d*)(s|m|h|d|w)$/i
const DURATION_RE = /^(\d+(?:\.\d+)?)\s*(ms|s|m|h|d|w)$/i
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const TIME_RE = /^(\d{2}):(\d{2})(?::(\d{2}))?$/

function pad2 (n) {
    return String(Math.floor(Math.abs(n))).padStart(2, '0')
}

function parseDuration (input) {
    if (typeof input === 'number') {
        return Number.isFinite(input) && input > 0 ? Math.round(input) : null
    }
    if (typeof input !== 'string') return null
    const trimmed = input.trim()
    if (!trimmed) return null
    if (/^\d+$/.test(trimmed)) {
        const ms = Number(trimmed)
        return Number.isFinite(ms) && ms > 0 ? Math.round(ms) : null
    }
    const match = DURATION_RE.exec(trimmed)
    if (!match) return null
    const value = Number(match[1])
    const unit = match[2].toLowerCase()
    const ms = value * UNIT_MS[unit]
    return Number.isFinite(ms) && ms > 0 ? Math.round(ms) : null
}

function formatDurationLabel (ms) {
    if (!ms || ms <= 0) return 'Off'
    if (ms % UNIT_MS.w === 0) return `${ms / UNIT_MS.w}w`
    if (ms % UNIT_MS.d === 0) return `${ms / UNIT_MS.d}d`
    if (ms % UNIT_MS.h === 0) return `${ms / UNIT_MS.h}h`
    if (ms % UNIT_MS.m === 0) return `${ms / UNIT_MS.m}m`
    if (ms % UNIT_MS.s === 0) return `${ms / UNIT_MS.s}s`
    return `${ms}ms`
}

function isRollingPreset (key) {
    if (typeof key !== 'string') return null
    const match = ROLLING_RE.exec(key.trim())
    if (!match) return null
    const count = Number(match[1])
    const unit = match[2].toLowerCase()
    const ms = count * UNIT_MS[unit]
    return Number.isFinite(ms) && ms > 0 ? ms : null
}

function isCalendarPreset (key) {
    return typeof key === 'string' && CALENDAR_PRESET_KEYS.includes(key.trim())
}

function isCurrentPeriodPreset (key) {
    return typeof key === 'string' && CURRENT_PERIOD_PRESETS.includes(key.trim())
}

function isValidPresetKey (key) {
    return isRollingPreset(key) !== null || isCalendarPreset(key)
}

function formatPresetLabel (key, presets = DEFAULT_PRESETS) {
    if (typeof key !== 'string') return ''
    const trimmed = key.trim()
    if (Array.isArray(presets)) {
        const found = presets.find((p) => p && p.key === trimmed && typeof p.label === 'string' && p.label.trim())
        if (found) return found.label.trim()
    }
    if (DEFAULT_CALENDAR_LABELS[trimmed]) {
        return DEFAULT_CALENDAR_LABELS[trimmed]
    }
    const match = ROLLING_RE.exec(trimmed)
    if (match) {
        const count = Number(match[1])
        const unitMap = {
            s: ['second', 'seconds'],
            m: ['minute', 'minutes'],
            h: ['hour', 'hours'],
            d: ['day', 'days'],
            w: ['week', 'weeks']
        }
        const names = unitMap[match[2].toLowerCase()]
        return `Last ${count} ${count === 1 ? names[0] : names[1]}`
    }
    return trimmed
}

function normalizePresets (presets) {
    if (!Array.isArray(presets) || presets.length === 0) {
        return DEFAULT_PRESETS.map((p) => ({ ...p }))
    }
    const seen = new Set()
    const out = []
    for (const item of presets) {
        const key = typeof item === 'string' ? item.trim() : (item && typeof item.key === 'string' ? item.key.trim() : '')
        if (!key || seen.has(key) || !isValidPresetKey(key)) continue
        seen.add(key)
        const label = (item && typeof item.label === 'string' && item.label.trim())
            ? item.label.trim()
            : formatPresetLabel(key, DEFAULT_PRESETS)
        out.push({ key, label })
    }
    return out.length > 0 ? out : DEFAULT_PRESETS.map((p) => ({ ...p }))
}

function sanitizeRefreshInterval (value) {
    if (value === 0 || value === '0' || value === null || value === false) return 0
    if (typeof value === 'string') {
        const trimmed = value.trim().toLowerCase()
        if (!trimmed || trimmed === 'off' || trimmed === 'none') return 0
        const parsed = parseDuration(trimmed)
        if (parsed === null) return null
        return Math.max(MIN_REFRESH_MS, parsed)
    }
    if (typeof value === 'number') {
        if (!Number.isFinite(value) || value < 0) return null
        if (value === 0) return 0
        return Math.max(MIN_REFRESH_MS, Math.round(value))
    }
    return null
}

function normalizeRefreshIntervals (list) {
    if (!Array.isArray(list) || list.length === 0) {
        return DEFAULT_REFRESH_INTERVALS.slice()
    }
    const seen = new Set()
    const out = []
    for (const item of list) {
        const sanitized = sanitizeRefreshInterval(item)
        if (sanitized === null || seen.has(sanitized)) continue
        seen.add(sanitized)
        out.push(sanitized)
    }
    if (out.length === 0) return DEFAULT_REFRESH_INTERVALS.slice()
    return out.sort((a, b) => a - b)
}

function getSystemTimeZone () {
    try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
    } catch {
        return 'UTC'
    }
}

function isValidTimeZone (tz) {
    if (typeof tz !== 'string' || !tz.trim()) return false
    const trimmed = tz.trim()
    if (trimmed === 'UTC') return true
    try {
        Intl.DateTimeFormat(undefined, { timeZone: trimmed })
        return true
    } catch {
        return false
    }
}

function resolveTimeZone (tz, fallbackLocalTz) {
    const localTz = isValidTimeZone(fallbackLocalTz) ? fallbackLocalTz.trim() : getSystemTimeZone()
    if (tz === undefined || tz === null || tz === '' || tz === 'local') {
        return { timezone: localTz, valid: true }
    }
    if (typeof tz !== 'string') {
        return { timezone: 'UTC', valid: false }
    }
    const trimmed = tz.trim()
    if (trimmed.toLowerCase() === 'local') {
        return { timezone: localTz, valid: true }
    }
    if (trimmed.toUpperCase() === 'UTC') {
        return { timezone: 'UTC', valid: true }
    }
    if (isValidTimeZone(trimmed)) {
        return { timezone: trimmed, valid: true }
    }
    return { timezone: 'UTC', valid: false }
}

const dtfCache = new Map()

function getPartsFormatter (timeZone) {
    let fmt = dtfCache.get(timeZone)
    if (!fmt) {
        fmt = new Intl.DateTimeFormat('en-US', {
            timeZone,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            weekday: 'short',
            hourCycle: 'h23'
        })
        if (dtfCache.size > 64) {
            const firstKey = dtfCache.keys().next().value
            dtfCache.delete(firstKey)
        }
        dtfCache.set(timeZone, fmt)
    }
    return fmt
}

function getZonedParts (epochMs, timeZone) {
    const safeTz = isValidTimeZone(timeZone) ? timeZone : 'UTC'
    const parts = getPartsFormatter(safeTz).formatToParts(new Date(epochMs))
    const out = { year: 1970, month: 1, day: 1, hour: 0, minute: 0, second: 0, weekday: 0 }
    for (const part of parts) {
        if (part.type === 'year') out.year = Number(part.value)
        else if (part.type === 'month') out.month = Number(part.value)
        else if (part.type === 'day') out.day = Number(part.value)
        else if (part.type === 'hour') {
            const h = Number(part.value)
            out.hour = h === 24 ? 0 : h
        } else if (part.type === 'minute') out.minute = Number(part.value)
        else if (part.type === 'second') out.second = Number(part.value)
        else if (part.type === 'weekday') out.weekday = WEEKDAY_MAP[part.value] ?? 0
    }
    return out
}

function getTimeZoneOffsetMs (epochMs, timeZone) {
    const safeTz = isValidTimeZone(timeZone) ? timeZone : 'UTC'
    if (safeTz === 'UTC') return 0
    const p = getZonedParts(epochMs, safeTz)
    const wallAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, 0)
    const roundedEpoch = Math.floor(epochMs / 1000) * 1000
    return wallAsUtc - roundedEpoch
}

function formatOffsetString (offsetMs) {
    const sign = offsetMs < 0 ? '-' : '+'
    const absMinutes = Math.round(Math.abs(offsetMs) / 60000)
    const hours = Math.floor(absMinutes / 60)
    const minutes = absMinutes % 60
    return `${sign}${pad2(hours)}:${pad2(minutes)}`
}

function getTimeZoneShortLabel (epochMs, timeZone) {
    if (timeZone === 'UTC') return 'UTC'
    try {
        const parts = new Intl.DateTimeFormat('en-US', {
            timeZone,
            timeZoneName: 'short'
        }).formatToParts(new Date(epochMs))
        const tzPart = parts.find((p) => p.type === 'timeZoneName')
        if (tzPart && tzPart.value) return tzPart.value
    } catch {
        // Fallback to numeric offset
    }
    return `UTC${formatOffsetString(getTimeZoneOffsetMs(epochMs, timeZone))}`
}

function zonedWallTimeToUtcMs ({ year, month, day, hour = 0, minute = 0, second = 0, ms = 0 }, timeZone) {
    const safeTz = isValidTimeZone(timeZone) ? timeZone : 'UTC'
    const nominalUtc = Date.UTC(year, month - 1, day, hour, minute, second, ms)
    if (safeTz === 'UTC') return nominalUtc
    const offset1 = getTimeZoneOffsetMs(nominalUtc, safeTz)
    const guess1 = nominalUtc - offset1
    const offset2 = getTimeZoneOffsetMs(guess1, safeTz)
    const guess2 = nominalUtc - offset2
    const offset3 = getTimeZoneOffsetMs(guess2, safeTz)
    if (offset2 !== offset3) {
        return nominalUtc - offset3
    }
    return guess2
}

function addCalendarDays ({ year, month, day }, deltaDays) {
    const d = new Date(Date.UTC(year, month - 1, day + deltaDays))
    return {
        year: d.getUTCFullYear(),
        month: d.getUTCMonth() + 1,
        day: d.getUTCDate()
    }
}

function getDaysInMonth (year, month) {
    return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

function formatLocalISO (epochMs, timeZone) {
    const safeTz = isValidTimeZone(timeZone) ? timeZone : 'UTC'
    const p = getZonedParts(epochMs, safeTz)
    const offsetMs = getTimeZoneOffsetMs(epochMs, safeTz)
    return `${p.year}-${pad2(p.month)}-${pad2(p.day)}T${pad2(p.hour)}:${pad2(p.minute)}:${pad2(p.second)}${formatOffsetString(offsetMs)}`
}

function formatDateInput (epochMs, timeZone) {
    const p = getZonedParts(epochMs, timeZone)
    return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`
}

function formatTimeInput (epochMs, timeZone) {
    const p = getZonedParts(epochMs, timeZone)
    return `${pad2(p.hour)}:${pad2(p.minute)}:${pad2(p.second)}`
}

function parseLocalDateTimeInput (dateStr, timeStr, timeZone) {
    if (typeof dateStr !== 'string') return null
    const dm = DATE_RE.exec(dateStr.trim())
    if (!dm) return null
    const year = Number(dm[1])
    const month = Number(dm[2])
    const day = Number(dm[3])
    if (month < 1 || month > 12 || day < 1 || day > getDaysInMonth(year, month)) return null

    let hour = 0
    let minute = 0
    let second = 0
    if (typeof timeStr === 'string' && timeStr.trim()) {
        const tm = TIME_RE.exec(timeStr.trim())
        if (!tm) return null
        hour = Number(tm[1])
        minute = Number(tm[2])
        second = tm[3] !== undefined ? Number(tm[3]) : 0
        if (hour > 23 || minute > 59 || second > 59) return null
    }
    return zonedWallTimeToUtcMs({ year, month, day, hour, minute, second, ms: 0 }, timeZone)
}

function formatDisplayRange (startMs, endMs, timeZone) {
    const safeTz = isValidTimeZone(timeZone) ? timeZone : 'UTC'
    const sp = getZonedParts(startMs, safeTz)
    const ep = getZonedParts(endMs, safeTz)
    const sameYear = sp.year === ep.year
    const sameDay = sameYear && sp.month === ep.month && sp.day === ep.day

    const monthShort = new Intl.DateTimeFormat('en-US', { timeZone: safeTz, month: 'short' })
    const startMon = monthShort.format(new Date(startMs))
    const endMon = monthShort.format(new Date(endMs))

    const fmtTime = (p) => (p.second !== 0
        ? `${pad2(p.hour)}:${pad2(p.minute)}:${pad2(p.second)}`
        : `${pad2(p.hour)}:${pad2(p.minute)}`)

    if (sameDay) {
        return `${startMon} ${sp.day}, ${fmtTime(sp)} – ${fmtTime(ep)}`
    }
    if (sameYear) {
        return `${startMon} ${sp.day}, ${fmtTime(sp)} – ${endMon} ${ep.day}, ${fmtTime(ep)}`
    }
    return `${startMon} ${sp.day}, ${sp.year} ${fmtTime(sp)} – ${endMon} ${ep.day}, ${ep.year} ${fmtTime(ep)}`
}

function parseTimestamp (value) {
    if (typeof value === 'number') {
        return Number.isFinite(value) ? Math.round(value) : null
    }
    if (value instanceof Date) {
        const ms = value.getTime()
        return Number.isFinite(ms) ? Math.round(ms) : null
    }
    if (typeof value === 'string' && value.trim()) {
        const trimmed = value.trim()
        if (/^-?\d+$/.test(trimmed)) {
            const ms = Number(trimmed)
            return Number.isFinite(ms) ? Math.round(ms) : null
        }
        const parsed = Date.parse(trimmed)
        return Number.isFinite(parsed) ? Math.round(parsed) : null
    }
    return null
}

function resolvePreset (presetKey, options = {}) {
    const now = typeof options.now === 'number' && Number.isFinite(options.now) ? Math.round(options.now) : Date.now()
    const tzResult = resolveTimeZone(options.timeZone, options.fallbackLocalTz)
    const timeZone = tzResult.timezone
    const weekStart = options.weekStart === 0 ? 0 : 1
    const presets = options.presets || DEFAULT_PRESETS

    if (typeof presetKey !== 'string') {
        return { error: `Invalid preset key: ${String(presetKey)}` }
    }
    const key = presetKey.trim()

    const rollingMs = isRollingPreset(key)
    if (rollingMs !== null) {
        return {
            start: now - rollingMs,
            end: now,
            mode: 'relative',
            preset: key,
            label: formatPresetLabel(key, presets),
            isRolling: true,
            isLiveEligible: true,
            timeZone
        }
    }

    if (!isCalendarPreset(key)) {
        return { error: `Unknown preset key: "${key}"` }
    }

    const nowParts = getZonedParts(now, timeZone)
    const todayDate = { year: nowParts.year, month: nowParts.month, day: nowParts.day }
    const startOfTodayMs = zonedWallTimeToUtcMs({ ...todayDate, hour: 0, minute: 0, second: 0, ms: 0 }, timeZone)

    let start
    let end
    let isLiveEligible = false

    if (key === 'today') {
        start = startOfTodayMs
        end = now
        isLiveEligible = true
    } else if (key === 'yesterday') {
        const yDate = addCalendarDays(todayDate, -1)
        start = zonedWallTimeToUtcMs({ ...yDate, hour: 0, minute: 0, second: 0, ms: 0 }, timeZone)
        end = startOfTodayMs
    } else if (key === 'thisWeek') {
        const diff = (nowParts.weekday - weekStart + 7) % 7
        const weekStartDate = addCalendarDays(todayDate, -diff)
        start = zonedWallTimeToUtcMs({ ...weekStartDate, hour: 0, minute: 0, second: 0, ms: 0 }, timeZone)
        end = now
        isLiveEligible = true
    } else if (key === 'lastWeek') {
        const diff = (nowParts.weekday - weekStart + 7) % 7
        const thisWeekStartDate = addCalendarDays(todayDate, -diff)
        const lastWeekStartDate = addCalendarDays(thisWeekStartDate, -7)
        start = zonedWallTimeToUtcMs({ ...lastWeekStartDate, hour: 0, minute: 0, second: 0, ms: 0 }, timeZone)
        end = zonedWallTimeToUtcMs({ ...thisWeekStartDate, hour: 0, minute: 0, second: 0, ms: 0 }, timeZone)
    } else if (key === 'thisMonth') {
        start = zonedWallTimeToUtcMs({ year: todayDate.year, month: todayDate.month, day: 1, hour: 0, minute: 0, second: 0, ms: 0 }, timeZone)
        end = now
        isLiveEligible = true
    } else if (key === 'lastMonth') {
        const thisMonthStart = zonedWallTimeToUtcMs({ year: todayDate.year, month: todayDate.month, day: 1, hour: 0, minute: 0, second: 0, ms: 0 }, timeZone)
        const prevMonthYear = todayDate.month === 1 ? todayDate.year - 1 : todayDate.year
        const prevMonth = todayDate.month === 1 ? 12 : todayDate.month - 1
        start = zonedWallTimeToUtcMs({ year: prevMonthYear, month: prevMonth, day: 1, hour: 0, minute: 0, second: 0, ms: 0 }, timeZone)
        end = thisMonthStart
    }

    return {
        start,
        end,
        mode: 'relative',
        preset: key,
        label: formatPresetLabel(key, presets),
        isRolling: false,
        isLiveEligible,
        timeZone
    }
}

function clampRange (range, options = {}) {
    const startRaw = parseTimestamp(range && range.start)
    const endRaw = parseTimestamp(range && range.end)
    if (startRaw === null || endRaw === null) {
        return { error: 'Invalid start or end timestamp' }
    }
    if (startRaw > endRaw) {
        return { error: 'Start time must be before or equal to end time' }
    }

    const now = typeof options.now === 'number' && Number.isFinite(options.now) ? Math.round(options.now) : Date.now()
    const maxRangeMs = parseDuration(options.maxRangeMs)
    const disallowFuture = Boolean(options.disallowFuture)

    let start = startRaw
    let end = endRaw
    let clamped = false
    const reasons = []

    if (disallowFuture && end > now) {
        end = now
        if (start > end) {
            start = end
        }
        clamped = true
        reasons.push('future')
    }

    if (maxRangeMs !== null && (end - start) > maxRangeMs) {
        start = end - maxRangeMs
        clamped = true
        reasons.push('maxRange')
    }

    return { start, end, clamped, reasons }
}

function stepRange (currentResolved, direction, options = {}) {
    const now = typeof options.now === 'number' && Number.isFinite(options.now) ? Math.round(options.now) : Date.now()
    const dir = direction >= 0 ? 1 : -1
    const start = parseTimestamp(currentResolved && currentResolved.start)
    const end = parseTimestamp(currentResolved && currentResolved.end)
    if (start === null || end === null || start > end) {
        return { error: 'Cannot step an invalid range' }
    }

    const durationMs = Math.max(MIN_REFRESH_MS, end - start)
    let nextStart = start + dir * durationMs
    let nextEnd = end + dir * durationMs
    let clamped = false
    const reasons = []

    if (options.disallowFuture && nextEnd > now) {
        nextEnd = now
        nextStart = Math.max(0, nextEnd - durationMs)
        clamped = true
        reasons.push('future')
    }

    return {
        start: nextStart,
        end: nextEnd,
        mode: 'absolute',
        preset: null,
        live: false,
        clamped,
        reasons
    }
}

function buildNormalizedPayload (state = {}, options = {}) {
    const now = typeof options.now === 'number' && Number.isFinite(options.now) ? Math.round(options.now) : Date.now()
    const weekStart = options.weekStart === 0 ? 0 : 1
    const presets = normalizePresets(options.presets)
    const maxRangeMs = options.maxRangeMs !== undefined ? parseDuration(options.maxRangeMs) : null
    const disallowFuture = Boolean(options.disallowFuture)
    const trigger = typeof options.trigger === 'string' && options.trigger ? options.trigger : (state.trigger || 'user')

    const tzInput = state.timezone !== undefined ? state.timezone : options.timezone
    const tzResult = resolveTimeZone(tzInput, options.fallbackLocalTz)
    if (!tzResult.valid) {
        return { error: `Invalid timezone: "${String(tzInput)}"` }
    }
    const timeZone = tzResult.timezone

    const rawRefresh = state.refreshInterval !== undefined ? state.refreshInterval : 0
    const refreshInterval = sanitizeRefreshInterval(rawRefresh)
    if (refreshInterval === null) {
        return { error: `Invalid refresh interval: ${String(rawRefresh)}` }
    }

    let start
    let end
    let mode
    let preset = null
    let label
    let isLiveEligible = false
    let clamped = false
    let reasons = []

    const requestedMode = state.mode === 'absolute' ? 'absolute' : (state.preset ? 'relative' : (state.start !== undefined && state.end !== undefined ? 'absolute' : 'relative'))

    if (requestedMode === 'relative' && state.preset) {
        const res = resolvePreset(state.preset, {
            now,
            timeZone,
            weekStart,
            presets,
            fallbackLocalTz: options.fallbackLocalTz
        })
        if (res.error) return { error: res.error }

        const clampRes = clampRange({ start: res.start, end: res.end }, { now, maxRangeMs, disallowFuture })
        if (clampRes.error) return { error: clampRes.error }

        start = clampRes.start
        end = clampRes.end
        clamped = clampRes.clamped
        reasons = clampRes.reasons
        mode = 'relative'
        preset = res.preset
        label = options.labelOverride || res.label
        isLiveEligible = res.isLiveEligible
    } else if (requestedMode === 'absolute') {
        const clampRes = clampRange({ start: state.start, end: state.end }, { now, maxRangeMs, disallowFuture })
        if (clampRes.error) return { error: clampRes.error }

        start = clampRes.start
        end = clampRes.end
        clamped = clampRes.clamped
        reasons = clampRes.reasons
        mode = 'absolute'
        preset = null
        label = options.labelOverride || formatDisplayRange(start, end, timeZone)
        isLiveEligible = false
    } else {
        return { error: 'Range state must specify either a valid preset or start/end timestamps' }
    }

    const live = mode === 'relative' && isLiveEligible && refreshInterval >= MIN_REFRESH_MS
    const offset = formatOffsetString(getTimeZoneOffsetMs(end, timeZone))

    const canonicalState = {
        mode,
        preset,
        start: mode === 'absolute' ? start : null,
        end: mode === 'absolute' ? end : null,
        timezone: state.timezone === 'local' ? 'local' : timeZone,
        refreshInterval,
        live
    }

    const payload = {
        start,
        end,
        startISO: new Date(start).toISOString(),
        endISO: new Date(end).toISOString(),
        startLocal: formatLocalISO(start, timeZone),
        endLocal: formatLocalISO(end, timeZone),
        durationMs: end - start,
        mode,
        preset,
        label,
        timezone: timeZone,
        offset,
        refreshInterval,
        live,
        trigger
    }

    return {
        payload,
        state: canonicalState,
        clamped,
        reasons
    }
}

module.exports = {
    MIN_REFRESH_MS,
    UNIT_MS,
    DEFAULT_PRESETS,
    DEFAULT_REFRESH_INTERVALS,
    CALENDAR_PRESET_KEYS,
    CURRENT_PERIOD_PRESETS,
    COMMON_TIMEZONES,
    pad2,
    parseDuration,
    formatDurationLabel,
    isRollingPreset,
    isCalendarPreset,
    isCurrentPeriodPreset,
    isValidPresetKey,
    formatPresetLabel,
    normalizePresets,
    sanitizeRefreshInterval,
    normalizeRefreshIntervals,
    getSystemTimeZone,
    isValidTimeZone,
    resolveTimeZone,
    getZonedParts,
    getTimeZoneOffsetMs,
    formatOffsetString,
    getTimeZoneShortLabel,
    zonedWallTimeToUtcMs,
    addCalendarDays,
    getDaysInMonth,
    formatLocalISO,
    formatDateInput,
    formatTimeInput,
    parseLocalDateTimeInput,
    formatDisplayRange,
    parseTimestamp,
    resolvePreset,
    clampRange,
    stepRange,
    buildNormalizedPayload
}
