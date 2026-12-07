/**
 * Display logic with no React dependency: status tokens, their labels, the
 * session-day rule, and the flash predicate. Keeping these here lets
 * `node --test` cover them without a DOM or a React copy.
 */
import { marketWindow } from '../host/market-clock.js'
import { displayClockSeconds } from '../shared/time.js'
import { t } from './strings.js'

/**
 * One stable token per display state. Localizing the token in `statusText()`
 * keeps callers independent of the active language.
 */
export function quoteStatus(row, quote, state, changedAt, interval) {
  if (state === 'halted') return 'halted'
  // A closed session explains a retained quote better than "cached": before the
  // open, yesterday's close is not stale data, it is simply yesterday's.
  const windowState = marketWindow(row.market, changedAt)
  if (quote && (windowState === 'weekend' || windowState === 'outside')) return 'closed'
  if (quote && windowState === 'break') return 'break'
  if (state === 'provider-error') return quote ? 'cached' : 'sourceError'
  if (state === 'no-quote') return quote ? 'cached' : 'noTrade'
  if (!quote) return 'pending'
  if (!state) return 'cached'
  if (quote.quoteAt == null) return 'unknownTime'
  if (changedAt - quote.quoteAt > Math.max(60_000, interval * 3000)) return 'stale'
  return null
}

const sessionDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
})

/** The Beijing trading date a timestamp belongs to, as `YYYY-MM-DD`. */
export const tradingDate = ms => Number.isFinite(ms) ? sessionDate.format(new Date(ms)) : ''

/**
 * Whether a quote belongs to the current Beijing trading day. A quote from an
 * earlier session keeps its price but must not present its change as today's:
 * before the open every stock would otherwise show the previous day's move.
 */
export function sameSession(quoteAt, now) {
  if (!Number.isFinite(quoteAt)) return false
  return tradingDate(quoteAt) === tradingDate(now)
}

/**
 * Short clock for a quote line: `HH:mm:ss` for today, `MM/DD HH:mm:ss` for an
 * earlier session so a cached quote cannot pass for a fresh one.
 */
export function quoteTimeLabel(ms, now = Date.now()) {
  if (!Number.isFinite(ms)) return '—'
  const clock = displayClockSeconds(ms)
  return tradingDate(ms) === tradingDate(now) ? clock : tradingDate(ms).slice(5).replace('-', '/') + ' ' + clock
}

/** Problems warn or error; ordinary session states stay quiet. */
export const STATUS_KIND = {
  halted: 'warn', cached: 'muted', sourceError: 'error', noTrade: 'muted', pending: 'muted',
  closed: 'muted', break: 'muted', unknownTime: 'muted', stale: 'warn',
}

export const statusKind = token => STATUS_KIND[token] || 'muted'

export const statusText = token => token ? t('status.' + token) : ''

/** A changed last price is the only signal that a poll produced new data. */
export function shouldFlash(previous, next) {
  if (!Number.isFinite(previous) || !Number.isFinite(next)) return false
  return previous !== next
}

/**
 * Up / down / flat counts for the panel summary. A row without a usable quote
 * (no last price yet) is not counted, so the totals match what the list shows.
 */
export function summarizeQuotes(rows, cached) {
  let up = 0
  let down = 0
  let flat = 0
  for (const row of rows) {
    const quote = cached?.[row.id]
    if (!quote || quote.last == null) continue
    const pct = quote.changePct
    if (pct == null) { flat += 1; continue }
    if (pct > 0.005) up += 1
    else if (pct < -0.005) down += 1
    else flat += 1
  }
  return { up, down, flat }
}
