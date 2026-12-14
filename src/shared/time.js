/**
 * One place for the Beijing-time formatters. The market clock, the list rows and
 * the ticker all render Shanghai wall-clock time, so they share these instances
 * instead of building three `Intl.DateTimeFormat` objects.
 */

const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

const clockSeconds = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
})

const stamp = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
})

const weekday = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Shanghai', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

/** `HH:mm` in Beijing time, `—` when the value is not a finite timestamp. */
export const displayClock = ms => Number.isFinite(ms) ? clock.format(new Date(ms)) : '—'

/** `HH:mm:ss` in Beijing time, used by the panel's check-time line. */
export const displayClockSeconds = ms => Number.isFinite(ms) ? clockSeconds.format(new Date(ms)) : '—'

/** `YYYY/MM/DD HH:mm:ss` in Beijing time, `未知` when the timestamp is unknown. */
export const fullClock = ms => Number.isFinite(ms) ? stamp.format(new Date(ms)) : '未知'

/** Beijing-time parts used by the market clock: weekday, hour, minute. */
export const shanghaiParts = ms => Object.fromEntries(weekday.formatToParts(ms).map(part => [part.type, part.value]))
