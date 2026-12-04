import { cleanName, DEFAULT_SETTINGS, MAX_SYMBOLS, settings, symbol } from '../shared/model.js'
import { t } from './strings.js'

export const PREFS = 'dsh-stock-watch/preferences-v1'
const CACHE = 'dsh-stock-watch/quotes-v1'

function read(storage, key) {
  try { return JSON.parse(storage.getItem(key) ?? 'null') } catch { return null }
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
    prefs: cleanPrefs(read(storage, PREFS)), cached, live: {}, issues: [], loading: false,
    lastChecked: null, error: null,
  }
  const listeners = new Set()
  function patch(value) {
    state = { ...state, ...value }
    for (const notify of listeners) notify()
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
      return save({ ...prefs, rows: [...prefs.rows, { ...tick, name: cleanName(item.name) }] })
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
  }
}
