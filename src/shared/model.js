import { parseCombo } from './shortcut.js'

export const INTERVALS = [5, 10, 15, 30]
export const DEFAULT_SETTINGS = {
  interval: 10, upColor: 'red', shortcut: 'Alt+Shift+S', tickerShortcut: 'Alt+Shift+T', showTicker: true,
}
export const MAX_SYMBOLS = 100
export const MAX_GROUPS = 20
export const MAX_GROUP_NAME = 8

/**
 * Host-side defaults. A profile row may override them in `cordis.patch.yml`;
 * `limitsOf()` clamps whatever arrives so a typo cannot stall every request.
 */
export const LIMITS = { batchSize: 30, minFetchAge: 4_500, cacheLimit: 600, searchCacheSize: 64 }

export function limitsOf(value) {
  const read = (key, min, max) => {
    const parsed = Number(value?.[key])
    return Number.isFinite(parsed) ? Math.min(max, Math.max(min, Math.round(parsed))) : LIMITS[key]
  }
  return {
    batchSize: read('batchSize', 1, 100),
    minFetchAge: read('minFetchAge', 0, 60_000),
    cacheLimit: read('cacheLimit', 20, 5_000),
    searchCacheSize: read('searchCacheSize', 4, 512),
  }
}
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

/** Group names are short labels; collapse whitespace and cap the length. */
export function cleanGroupName(name) {
  return typeof name === 'string' ? name.trim().replace(/\s+/g, ' ').slice(0, MAX_GROUP_NAME) : ''
}

export function settings(value) {
  return {
    interval: INTERVALS.includes(value?.interval) ? value.interval : DEFAULT_SETTINGS.interval,
    upColor: value?.upColor === 'green' ? 'green' : 'red',
    shortcut: value && 'shortcut' in value ? parseCombo(value.shortcut) : DEFAULT_SETTINGS.shortcut,
    tickerShortcut: value && 'tickerShortcut' in value ? parseCombo(value.tickerShortcut) : DEFAULT_SETTINGS.tickerShortcut,
    showTicker: value?.showTicker !== false,
  }
}

export function moves(last, previousClose) {
  if (!Number.isFinite(last) || last <= 0 || !Number.isFinite(previousClose) || previousClose <= 0) {
    return { change: null, changePct: null }
  }
  const change = last - previousClose
  return { change, changePct: change / previousClose * 100 }
}

export { displayClock as displayTime } from './time.js'

export function displayValue(value, { sign = false, decimals = 2 } = {}) {
  if (!Number.isFinite(value)) return '—'
  const rounded = Number(value.toFixed(decimals))
  return (sign && rounded > 0 ? '+' : '') + rounded.toFixed(decimals)
}

export const displayPct = value => Number.isFinite(value) ? displayValue(value, { sign: true }) + '%' : '—'
export const direction = value => !Number.isFinite(value) || Math.abs(value) < 0.005 ? 'flat' : value > 0 ? 'up' : 'down'

/**
 * Volume and turnover arrive in shares and yuan, which are unreadable at seven
 * digits. Shorten to 亿/万 while keeping two decimals, as broker cards do.
 */
export function compactCount(value) {
  if (!Number.isFinite(value) || value <= 0) return '—'
  if (value >= 1e8) return (value / 1e8).toFixed(2) + '亿'
  if (value >= 1e4) return (value / 1e4).toFixed(2) + '万'
  return String(Math.round(value))
}
