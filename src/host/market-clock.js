import { shanghaiParts } from '../shared/time.js'

export function marketWindow(market, timestamp) {
  const parts = shanghaiParts(timestamp)
  if (parts.weekday === 'Sat' || parts.weekday === 'Sun') return 'weekend'
  const minute = Number(parts.hour) * 60 + Number(parts.minute)
  const morningEnd = market === 'HK' ? 720 : 690
  const afternoonEnd = market === 'HK' ? 960 : 900
  if ((minute >= 570 && minute < morningEnd) || (minute >= 780 && minute < afternoonEnd)) return 'scheduled'
  if (minute >= morningEnd && minute < 780) return 'break'
  return 'outside'
}
