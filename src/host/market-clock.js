import { shanghaiParts } from '../shared/time.js'

/**
 * Pre-open call auction. A-share quotes publish their indicative price before
 * the continuous session; polling must stay at the fast interval there, and the
 * Sina feed carries that price only in the bid/ask fields.
 */
const AUCTION_START = { SH: 555, SZ: 555, BJ: 555, HK: 540 }
const AUCTION_END = 570

/** Minutes since midnight in Beijing time for one timestamp. */
export function marketMinute(timestamp) {
  const parts = shanghaiParts(timestamp)
  return Number(parts.hour) * 60 + Number(parts.minute)
}

/** Whether a timestamp falls in the market's pre-open auction window. */
export function isAuction(market, timestamp) {
  if (!Number.isFinite(timestamp)) return false
  const parts = shanghaiParts(timestamp)
  if (parts.weekday === 'Sat' || parts.weekday === 'Sun') return false
  const start = AUCTION_START[market] ?? AUCTION_START.SH
  const minute = Number(parts.hour) * 60 + Number(parts.minute)
  return minute >= start && minute < AUCTION_END
}

export function marketWindow(market, timestamp) {
  const parts = shanghaiParts(timestamp)
  if (parts.weekday === 'Sat' || parts.weekday === 'Sun') return 'weekend'
  const minute = Number(parts.hour) * 60 + Number(parts.minute)
  const auctionStart = AUCTION_START[market] ?? AUCTION_START.SH
  if (minute >= auctionStart && minute < AUCTION_END) return 'auction'
  const morningEnd = market === 'HK' ? 720 : 690
  const afternoonEnd = market === 'HK' ? 960 : 900
  if ((minute >= 570 && minute < morningEnd) || (minute >= 780 && minute < afternoonEnd)) return 'scheduled'
  if (minute >= morningEnd && minute < 780) return 'break'
  return 'outside'
}
