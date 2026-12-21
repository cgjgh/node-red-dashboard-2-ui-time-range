<template>
    <div class="nrdb-tr-cal" @mouseleave="hoverDate = null">
        <div class="nrdb-tr-cal-header">
            <button
                type="button"
                class="nrdb-tr-cal-nav"
                aria-label="Previous month"
                @click="shiftMonth(-1)"
            >
                &lsaquo;
            </button>
            <span class="nrdb-tr-cal-title">{{ monthLabel }}</span>
            <button
                type="button"
                class="nrdb-tr-cal-nav"
                aria-label="Next month"
                @click="shiftMonth(1)"
            >
                &rsaquo;
            </button>
        </div>

        <div class="nrdb-tr-cal-grid">
            <div v-for="dow in weekdayHeaders" :key="dow" class="nrdb-tr-cal-dow">
                {{ dow }}
            </div>

            <button
                v-for="cell in calendarCells"
                :key="cell.iso"
                type="button"
                class="nrdb-tr-cal-day"
                :class="{
                    'nrdb-tr-cal-day--outside': !cell.inMonth,
                    'nrdb-tr-cal-day--today': cell.iso === todayDate,
                    'nrdb-tr-cal-day--in-range': isInRange(cell.iso),
                    'nrdb-tr-cal-day--edge': isEdge(cell.iso)
                }"
                :disabled="cell.isFuture"
                :aria-label="cell.iso"
                :aria-pressed="isEdge(cell.iso)"
                @click="onDayClick(cell.iso)"
                @mouseenter="onDayHover(cell.iso)"
            >
                {{ cell.day }}
            </button>
        </div>
    </div>
</template>

<script>
import timeMath from '../../lib/time-math.js'

const MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
]
const DOW_LABELS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']

function parseDateIso (iso) {
    if (typeof iso !== 'string') return null
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim())
    if (!m) return null
    return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) }
}

function toIso (year, month, day) {
    return `${year}-${timeMath.pad2(month)}-${timeMath.pad2(day)}`
}

export default {
    name: 'MiniCalendar',
    props: {
        startDate: { type: String, default: '' },
        endDate: { type: String, default: '' },
        todayDate: { type: String, default: '' },
        weekStart: { type: Number, default: 1 },
        disallowFuture: { type: Boolean, default: true }
    },
    emits: ['select-range'],
    data () {
        const anchor = parseDateIso(this.endDate) || parseDateIso(this.startDate) || parseDateIso(this.todayDate) || { year: 2026, month: 1, day: 1 }
        return {
            viewYear: anchor.year,
            viewMonth: anchor.month,
            pendingStart: null,
            hoverDate: null
        }
    },
    computed: {
        monthLabel () {
            return `${MONTH_NAMES[this.viewMonth - 1]} ${this.viewYear}`
        },
        weekdayHeaders () {
            const ws = this.weekStart === 0 ? 0 : 1
            const out = []
            for (let i = 0; i < 7; i++) {
                out.push(DOW_LABELS[(ws + i) % 7])
            }
            return out
        },
        calendarCells () {
            const ws = this.weekStart === 0 ? 0 : 1
            const firstDow = new Date(Date.UTC(this.viewYear, this.viewMonth - 1, 1)).getUTCDay()
            const leading = (firstDow - ws + 7) % 7
            const daysInCurrent = timeMath.getDaysInMonth(this.viewYear, this.viewMonth)

            const prevYear = this.viewMonth === 1 ? this.viewYear - 1 : this.viewYear
            const prevMonth = this.viewMonth === 1 ? 12 : this.viewMonth - 1
            const daysInPrev = timeMath.getDaysInMonth(prevYear, prevMonth)

            const nextYear = this.viewMonth === 12 ? this.viewYear + 1 : this.viewYear
            const nextMonth = this.viewMonth === 12 ? 1 : this.viewMonth + 1

            const cells = []
            for (let i = leading - 1; i >= 0; i--) {
                const day = daysInPrev - i
                const iso = toIso(prevYear, prevMonth, day)
                cells.push({
                    iso,
                    day,
                    inMonth: false,
                    isFuture: Boolean(this.disallowFuture && this.todayDate && iso > this.todayDate)
                })
            }
            for (let day = 1; day <= daysInCurrent; day++) {
                const iso = toIso(this.viewYear, this.viewMonth, day)
                cells.push({
                    iso,
                    day,
                    inMonth: true,
                    isFuture: Boolean(this.disallowFuture && this.todayDate && iso > this.todayDate)
                })
            }
            const remaining = (7 - (cells.length % 7)) % 7
            for (let day = 1; day <= remaining; day++) {
                const iso = toIso(nextYear, nextMonth, day)
                cells.push({
                    iso,
                    day,
                    inMonth: false,
                    isFuture: Boolean(this.disallowFuture && this.todayDate && iso > this.todayDate)
                })
            }
            return cells
        },
        displayRange () {
            if (this.pendingStart) {
                const other = this.hoverDate || this.pendingStart
                return other < this.pendingStart
                    ? { start: other, end: this.pendingStart }
                    : { start: this.pendingStart, end: other }
            }
            return {
                start: this.startDate || '',
                end: this.endDate || ''
            }
        }
    },
    watch: {
        endDate (val) {
            const parsed = parseDateIso(val)
            if (parsed && !this.pendingStart) {
                this.viewYear = parsed.year
                this.viewMonth = parsed.month
            }
        }
    },
    methods: {
        shiftMonth (delta) {
            let m = this.viewMonth + delta
            let y = this.viewYear
            if (m < 1) {
                m = 12
                y -= 1
            } else if (m > 12) {
                m = 1
                y += 1
            }
            this.viewYear = y
            this.viewMonth = m
        },
        isEdge (iso) {
            const r = this.displayRange
            return Boolean((r.start && iso === r.start) || (r.end && iso === r.end))
        },
        isInRange (iso) {
            const r = this.displayRange
            if (!r.start || !r.end) return false
            return iso > r.start && iso < r.end
        },
        onDayHover (iso) {
            if (this.pendingStart) {
                this.hoverDate = iso
            }
        },
        onDayClick (iso) {
            if (!this.pendingStart) {
                this.pendingStart = iso
                this.hoverDate = iso
                return
            }
            const startDate = iso < this.pendingStart ? iso : this.pendingStart
            const endDate = iso < this.pendingStart ? this.pendingStart : iso
            this.pendingStart = null
            this.hoverDate = null
            this.$emit('select-range', { startDate, endDate })
        }
    }
}
</script>
