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
  if (!state) return 'cached'
  const windowState = marketWindow(row.market, changedAt)
  if (windowState === 'weekend' || windowState === 'outside') return 'closed'
  if (windowState === 'break') return 'break'
  if (quote.quoteAt == null) return 'unknownTime'
  if (changedAt - quote.quoteAt > Math.max(60_000, interval * 3000)) return 'stale'
  return null
}

export const statusText = token => token ? t('status.' + token) : ''

/** A changed last price is the only signal that a poll produced new data. */
export function shouldFlash(previous, next) {
  if (!Number.isFinite(previous) || !Number.isFinite(next)) return false
  return previous !== next
}
