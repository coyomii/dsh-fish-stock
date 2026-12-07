import { cleanName, DEFAULT_SETTINGS, MAX_SYMBOLS, settings, symbol } from '../shared/model.js'
import { t } from './strings.js'

export const PREFS = 'dsh-stock-watch/preferences-v1'
const CACHE = 'dsh-stock-watch/quotes-v1'
export const STATS = 'dsh-stock-watch/stats-v1'
export const RECENTS = 'dsh-stock-watch/recents-v1'
const MAX_RECENTS = 6

function cleanRecents(value) {
  const list = Array.isArray(value) ? value : []
  const seen = new Set()
  const out = []
  for (const item of list) {
    const tick = symbol(item?.id)
    if (!tick || seen.has(tick.id)) continue
    seen.add(tick.id)
    out.push({ ...tick, name: cleanName(item.name) })
    if (out.length >= MAX_RECENTS) break
  }
  return out
}

function read(storage, key) {
  try { return JSON.parse(storage.getItem(key) ?? 'null') } catch { return null }
}

function cleanStats(value) {
  const count = key => Number.isFinite(Number(value?.[key])) ? Math.max(0, Math.round(Number(value[key]))) : 0
  return { opened: count('opened'), refreshes: count('refreshes'), failures: count('failures') }
}

/**
 * Accept an exported document, a plain array, or a whitespace/comma separated
 * list of codes. Returns `null` when the text is neither.
 */
export function parseImport(value) {
  if (Array.isArray(value)) return value
  if (typeof value !== 'string') return null
  const text = value.trim()
  if (!text) return []
  if (text.startsWith('{') || text.startsWith('[')) {
    try {
      const parsed = JSON.parse(text)
      if (Array.isArray(parsed)) return parsed
      if (Array.isArray(parsed?.rows)) return parsed.rows
    } catch {
      return null
    }
    return null
  }
  return text.split(/[\s,;]+/).filter(Boolean).map(id => ({ id }))
}

function cleanPrefs(value) {
  const rows = new Map()
  const list = Array.isArray(value?.rows) ? value.rows : []
  for (const row of list.slice(0, MAX_SYMBOLS)) {
    const tick = symbol(row?.id)
    if (tick) rows.set(tick.id, { ...tick, name: cleanName(row.name) })
  }
  return {
    rows: [...rows.values()],
    pinned: rows.has(value?.pinned) ? value.pinned : null,
    ticker: Array.isArray(value?.ticker) ? [...new Set(value.ticker)].filter(id => rows.has(id)) : [],
    settings: settings(value?.settings ?? DEFAULT_SETTINGS),
  }
}

export function createStore(storage) {
  const saved = read(storage, CACHE)
  const cached = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {}
  let state = {
    prefs: cleanPrefs(read(storage, PREFS)), cached, stats: cleanStats(read(storage, STATS)),
    recents: cleanRecents(read(storage, RECENTS)),
    live: {}, issues: [], loading: false, lastChecked: null, error: null,
  }
  const listeners = new Set()
  function patch(value) {
    state = { ...state, ...value }
    for (const notify of listeners) notify()
  }

  function remember(item) {
    const next = cleanRecents([item, ...state.recents])
    try { storage.setItem(RECENTS, JSON.stringify(next)) } catch { /* storage may be full */ }
    patch({ recents: next })
  }

  function save(value) {
    try {
      storage.setItem(PREFS, JSON.stringify(value))
      patch({ prefs: value, error: null })
      return true
    } catch {
      patch({ error: t('error.save') })
      return false
    }
  }

  function activeCache(rows, incoming) {
    const current = { ...state.cached, ...incoming }
    return Object.fromEntries(rows.map(row => [row.id, current[row.id]]).filter(([, value]) => value))
  }

  function writeCache(value) {
    try { storage.setItem(CACHE, JSON.stringify(value)) } catch {
      // Previous persistent cache is still available. Preferences write separately.
    }
  }

  function keepStats(value) {
    try { storage.setItem(STATS, JSON.stringify(value)) } catch { /* statistics are best effort */ }
    patch({ stats: value })
  }

  return {
    get: () => state,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    add(item) {
      const tick = symbol(item?.id)
      const { prefs } = state
      if (!tick || prefs.rows.some(row => row.id === tick.id)) return false
      if (prefs.rows.length >= MAX_SYMBOLS) {
        patch({ error: t('error.limit', { count: MAX_SYMBOLS }) })
        return false
      }
      const saved = save({ ...prefs, rows: [...prefs.rows, { ...tick, name: cleanName(item.name) }] })
      if (saved) remember({ ...tick, name: cleanName(item.name) })
      return saved
    },
    remove(id) {
      const { prefs } = state
      const rows = prefs.rows.filter(row => row.id !== id)
      if (!save({
        ...prefs, rows, pinned: prefs.pinned === id ? null : prefs.pinned,
        ticker: prefs.ticker.filter(tick => tick !== id),
      })) return false
      const cached = activeCache(rows, {})
      const live = { ...state.live }
      delete live[id]
      writeCache(cached)
      patch({ cached, live })
      return true
    },
    pin(id) {
      const { prefs } = state
      if (prefs.rows.some(row => row.id === id)) save({ ...prefs, pinned: prefs.pinned === id ? null : id })
    },
    toggleTicker(id) {
      const { prefs } = state
      if (!prefs.rows.some(row => row.id === id)) return
      const ticker = prefs.ticker.includes(id) ? prefs.ticker.filter(tick => tick !== id) : [...prefs.ticker, id]
      save({ ...prefs, ticker })
    },
    moveTicker(id, offset) {
      const { prefs } = state
      const ticker = [...prefs.ticker]
      const index = ticker.indexOf(id)
      const target = index + offset
      if (index < 0 || target < 0 || target >= ticker.length) return
      ticker.splice(index, 1)
      ticker.splice(target, 0, id)
      save({ ...prefs, ticker })
    },
    move(id, offset) {
      const { prefs } = state
      const rows = [...prefs.rows]
      const index = rows.findIndex(row => row.id === id)
      const target = index + offset
      if (index < 0 || target < 0 || target >= rows.length) return
      const [row] = rows.splice(index, 1)
      rows.splice(target, 0, row)
      save({ ...prefs, rows })
    },
    moveTo(id, index) {
      const { prefs } = state
      const rows = [...prefs.rows]
      const from = rows.findIndex(row => row.id === id)
      const target = Math.max(0, Math.min(rows.length - 1, index))
      if (from < 0 || from === target) return
      const [row] = rows.splice(from, 1)
      rows.splice(target, 0, row)
      save({ ...prefs, rows })
    },
    moveTickerTo(id, index) {
      const { prefs } = state
      const ticker = [...prefs.ticker]
      const from = ticker.indexOf(id)
      const target = Math.max(0, Math.min(ticker.length - 1, index))
      if (from < 0 || from === target) return
      ticker.splice(from, 1)
      ticker.splice(target, 0, id)
      save({ ...prefs, ticker })
    },
    configure(value) {
      const { prefs } = state
      save({ ...prefs, settings: settings({ ...prefs.settings, ...value }) })
    },
    accept(result) {
      const { rows: watched } = state.prefs
      const ids = new Set(watched.map(row => row.id))
      const live = { ...state.live }
      const incoming = {}
      for (const row of result.rows) {
        if (!ids.has(row.id)) continue
        live[row.id] = row.state
        if (!row.quote) continue
        const old = state.cached[row.id]
        if (old?.quoteAt != null && (row.quote.quoteAt == null || row.quote.quoteAt < old.quoteAt)) continue
        incoming[row.id] = row.quote
      }
      const cached = activeCache(watched, incoming)
      if (Object.keys(incoming).some(id => state.cached[id]?.fetchedAt !== incoming[id].fetchedAt)) writeCache(cached)
      patch({ cached, live, issues: result.issues, lastChecked: Date.now(), loading: false })
    },
    setLoading(loading) { patch({ loading }) },
    noteOpen() { keepStats({ ...state.stats, opened: state.stats.opened + 1 }) },
    noteRefresh(ok) {
      const stats = { ...state.stats, refreshes: state.stats.refreshes + 1 }
      if (!ok) stats.failures += 1
      keepStats(stats)
    },
    exportPrefs() {
      const { rows, ticker, pinned, settings: values } = state.prefs
      return { version: 1, rows: rows.map(row => ({ id: row.id, name: row.name })), ticker, pinned, settings: values }
    },
    importPrefs(payload) {
      const items = parseImport(payload)
      if (!items) return null
      const { prefs } = state
      const rows = [...prefs.rows]
      const known = new Set(rows.map(row => row.id))
      let added = 0
      let skipped = 0
      for (const item of items) {
        if (rows.length >= MAX_SYMBOLS) { skipped += 1; continue }
        const tick = symbol(typeof item === 'string' ? item : item?.id)
        if (!tick || known.has(tick.id)) { skipped += 1; continue }
        rows.push({ ...tick, name: cleanName(typeof item === 'string' ? '' : item?.name) })
        known.add(tick.id)
        added += 1
      }
      if (added && !save({ ...prefs, rows })) return { added: 0, skipped: skipped + added }
      return { added, skipped }
    },
    failed(failure) {
      const code = typeof failure?.code === 'string' && failure.code ? failure.code : 'unavailable'
      const issue = { provider: 'host', code, retryAt: null }
      if (typeof failure?.message === 'string' && failure.message) issue.detail = failure.message.slice(0, 200)
      patch({ loading: false, issues: [issue] })
    },
    resync() {
      const prefs = cleanPrefs(read(storage, PREFS))
      if (JSON.stringify(state.prefs) !== JSON.stringify(prefs)) patch({ prefs })
    },
    clearRecents() {
      try { storage.setItem(RECENTS, '[]') } catch { /* storage may be unavailable */ }
      patch({ recents: [] })
    },
  }
}
