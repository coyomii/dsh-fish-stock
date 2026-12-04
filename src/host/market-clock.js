const zone = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Shanghai', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

export function marketWindow(market, timestamp) {
  const parts = Object.fromEntries(zone.formatToParts(timestamp).map(x => [x.type, x.value]))
  if (parts.weekday === 'Sat' || parts.weekday === 'Sun') return 'weekend'
  const minute = Number(parts.hour) * 60 + Number(parts.minute)
  const morningEnd = market === 'HK' ? 720 : 690
  const afternoonEnd = market === 'HK' ? 960 : 900
  if ((minute >= 570 && minute < morningEnd) || (minute >= 780 && minute < afternoonEnd)) return 'scheduled'
  if (minute >= morningEnd && minute < 780) return 'break'
  return 'outside'
}
