/**
 * Display logic with no React dependency: status tokens, their labels, and the
 * rule for flashing a changed price. Keeping these here lets `node --test`
 * cover them without a DOM or a React copy.
 */
import { marketWindow } from '../host/market-clock.js'
import { t } from './strings.js'

/**
 * One stable token per display state. Localizing the token in `statusText()`
 * keeps callers independent of the active language.
 */
export function quoteStatus(row, quote, state, changedAt, interval) {
  if (state === 'halted') return 'halted'
  if (state === 'provider-error') return quote ? 'cached' : 'sourceError'
  if (state === 'no-quote') return quote ? 'cached' : 'noTrade'
  if (!quote) return 'pending'
  // Session state explains a quote with no live answer better than "cached":
  // before the open, yesterday's close is not stale data, it is a closed market.
  const windowState = marketWindow(row.market, changedAt)
  if (windowState === 'weekend' || windowState === 'outside') return 'closed'
  if (windowState === 'break') return 'break'
  if (!state) return 'cached'
  if (quote.quoteAt == null) return 'unknownTime'
  if (changedAt - quote.quoteAt > Math.max(60_000, interval * 3000)) return 'stale'
  return null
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
