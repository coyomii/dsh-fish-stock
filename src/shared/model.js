export const INTERVALS = [5, 10, 15, 30]
export const DEFAULT_SETTINGS = { interval: 10, upColor: 'red' }
export const MAX_SYMBOLS = 100
export const SEEDS = [
  { id: 'SH.000001', name: '上证指数' },
  { id: 'SZ.399001', name: '深证成指' },
  { id: 'SH.600519', name: '贵州茅台' },
  { id: 'HK.00700', name: '腾讯控股' },
]

export function symbol(id) {
  if (typeof id !== 'string') return null
  const match = /^(SH|SZ|BJ|HK)[.:]?(\d+)$/i.exec(id.trim())
  if (!match) return null
  const market = match[1].toUpperCase()
  const code = market === 'HK' ? match[2].padStart(5, '0') : match[2]
  if (code.length !== (market === 'HK' ? 5 : 6)) return null
  return { id: market + '.' + code, market, code }
}

export function cleanName(name) {
  return typeof name === 'string' ? name.trim().slice(0, 48) : ''
}

export function settings(value) {
  return {
    interval: INTERVALS.includes(value?.interval) ? value.interval : DEFAULT_SETTINGS.interval,
    upColor: value?.upColor === 'green' ? 'green' : 'red',
  }
}

export function moves(last, previousClose) {
  if (!Number.isFinite(last) || last <= 0 || !Number.isFinite(previousClose) || previousClose <= 0) {
    return { change: null, changePct: null }
  }
  const change = last - previousClose
  return { change, changePct: change / previousClose * 100 }
}

const localTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})
export const displayTime = ms => Number.isFinite(ms) ? localTime.format(new Date(ms)) : '—'

export function displayValue(value, { sign = false, decimals = 2 } = {}) {
  if (!Number.isFinite(value)) return '—'
  const rounded = Number(value.toFixed(decimals))
  return (sign && rounded > 0 ? '+' : '') + rounded.toFixed(decimals)
}

export const displayPct = value => Number.isFinite(value) ? displayValue(value, { sign: true }) + '%' : '—'
export const direction = value => !Number.isFinite(value) || Math.abs(value) < 0.005 ? 'flat' : value > 0 ? 'up' : 'down'
