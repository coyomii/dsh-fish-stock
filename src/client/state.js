import {
  cleanGroupName, cleanName, DEFAULT_SETTINGS, MAX_GROUP_NAME, MAX_GROUPS, MAX_SYMBOLS, settings, symbol,
} from '../shared/model.js'
import { t } from './strings.js'

export const PREFS = 'dsh-fish-stock/preferences-v1'
const CACHE = 'dsh-fish-stock/quotes-v1'
export const STATS = 'dsh-fish-stock/stats-v1'
export const RECENTS = 'dsh-fish-stock/recents-v1'
export const DEFAULT_GROUP = 'default'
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

/**
 * Groups own ordered id lists; the rows stay the master table. A stock may
 * appear in several groups but only once per group. Missing memberships
 * collapse into the default group, which always exists and sorts first.
 */
function cleanGroups(value, rows) {
  const byId = new Map(rows.map(row => [row.id, row]))
  const groups = []
  for (const item of Array.isArray(value) ? value : []) {
    if (groups.length >= MAX_GROUPS - 1) break
    const id = typeof item?.id === 'string' && item.id && item.id !== DEFAULT_GROUP ? item.id : null
    if (!id || groups.some(group => group.id === id)) continue
    const ids = []
    for (const raw of Array.isArray(item.ids) ? item.ids : []) {
      if (!byId.has(raw) || ids.includes(raw)) continue
      ids.push(raw)
    }
    groups.push({ id, name: cleanGroupName(item.name), ids })
  }
  const defaultItem = Array.isArray(value) ? value.find(item => item?.id === DEFAULT_GROUP) : null
  const defaultIds = []
  for (const raw of Array.isArray(defaultItem?.ids) ? defaultItem.ids : []) {
    if (byId.has(raw) && !defaultIds.includes(raw)) defaultIds.push(raw)
  }
  const covered = new Set([...defaultIds, ...groups.flatMap(group => group.ids)])
  for (const row of rows) if (!covered.has(row.id)) defaultIds.push(row.id)
  return [{ id: DEFAULT_GROUP, name: cleanGroupName(defaultItem?.name), ids: defaultIds }, ...groups]
}

function cleanPrefs(value) {
  const rows = new Map()
  const list = Array.isArray(value?.rows) ? value.rows : []
  for (const row of list.slice(0, MAX_SYMBOLS)) {
    const tick = symbol(row?.id)
    if (tick) rows.set(tick.id, { ...tick, name: cleanName(row.name), ...(Number.isFinite(row.addedAt) ? { addedAt: row.addedAt } : {}) })
  }
  const masters = [...rows.values()]
  const groups = cleanGroups(value?.groups, masters)
  return {
    rows: masters,
    groups,
    activeGroup: groups.some(group => group.id === value?.activeGroup) ? value.activeGroup : DEFAULT_GROUP,
    pinned: rows.has(value?.pinned) ? value.pinned : null,
    ticker: Array.isArray(value?.ticker) ? [...new Set(value.ticker)].filter(id => rows.has(id)) : [],
    settings: settings(value?.settings ?? DEFAULT_SETTINGS),
  }
}

const LEGACY_KEYS = {
  [PREFS]: 'dsh-stock-watch/preferences-v1',
  [CACHE]: 'dsh-stock-watch/quotes-v1',
  [STATS]: 'dsh-stock-watch/stats-v1',
  [RECENTS]: 'dsh-stock-watch/recents-v1',
}

/** Read through to the pre-rename keys once, so existing installs keep their data. */
function withLegacy(storage) {
  return {
    getItem(key) {
      const value = storage.getItem(key)
      if (value != null) return value
      const legacy = LEGACY_KEYS[key]
      return legacy ? storage.getItem(legacy) : null
    },
    setItem(key, value) { storage.setItem(key, value) },
  }
}

export function createStore(rawStorage) {
  const storage = withLegacy(rawStorage)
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
      if (!tick) return false
      const group = prefs.groups.find(entry => entry.id === prefs.activeGroup) ?? prefs.groups[0]
      if (group.ids.includes(tick.id)) return false
      const known = prefs.rows.some(row => row.id === tick.id)
      if (!known && prefs.rows.length >= MAX_SYMBOLS) {
        patch({ error: t('error.limit', { count: MAX_SYMBOLS }) })
        return false
      }
      const entry = { ...tick, name: cleanName(item.name), addedAt: Date.now() }
      const rows = known ? prefs.rows : [...prefs.rows, entry]
      const groups = prefs.groups.map(item2 => item2.id === group.id
        ? { ...item2, ids: [...item2.ids, tick.id] }
        : item2)
      const saved = save({ ...prefs, rows, groups })
      if (saved && !known) remember(entry)
      return saved
    },
    remove(id, scope = 'all') {
      const { prefs } = state
      const source = prefs.groups.find(group => group.id === prefs.activeGroup)
      const groups = prefs.groups.map(group => (scope === 'all' || group.id === source?.id)
        ? { ...group, ids: group.ids.filter(member => member !== id) }
        : group)
      const stillUsed = groups.some(group => group.ids.includes(id))
      const rows = stillUsed ? prefs.rows : prefs.rows.filter(row => row.id !== id)
      if (!save({
        ...prefs, rows, groups,
        pinned: stillUsed ? prefs.pinned : (prefs.pinned === id ? null : prefs.pinned),
        ticker: stillUsed ? prefs.ticker : prefs.ticker.filter(tick => tick !== id),
      })) return false
      if (!stillUsed) {
        const cached = activeCache(rows, {})
        const live = { ...state.live }
        delete live[id]
        writeCache(cached)
        patch({ cached, live })
      }
      return true
    },
    removeMany(ids, scope = 'all') {
      const { prefs } = state
      const picked = new Set(Array.isArray(ids) ? ids : [])
      if (!picked.size) return false
      const source = prefs.groups.find(group => group.id === prefs.activeGroup)
      const groups = prefs.groups.map(group => (scope === 'all' || group.id === source?.id)
        ? { ...group, ids: group.ids.filter(member => !picked.has(member)) }
        : group)
      const remaining = new Set(groups.flatMap(group => group.ids))
      const rows = prefs.rows.filter(row => remaining.has(row.id))
      if (!save({
        ...prefs, rows, groups,
        pinned: remaining.has(prefs.pinned) ? prefs.pinned : null,
        ticker: prefs.ticker.filter(tick => remaining.has(tick)),
      })) return false
      const cached = activeCache(rows, {})
      const live = { ...state.live }
      for (const id of picked) delete live[id]
      writeCache(cached)
      patch({ cached, live })
      return true
    },
    /** Snapshot before a destructive action so the panel can offer Undo for a few seconds. */
    capture() {
      return {
        prefs: JSON.parse(JSON.stringify(state.prefs)),
        cached: JSON.parse(JSON.stringify(state.cached)),
      }
    },
    restore(snapshot) {
      if (!snapshot?.prefs) return false
      const prefs = cleanPrefs(snapshot.prefs)
      if (!save(prefs)) return false
      const incoming = { ...(snapshot.cached ?? {}) }
      for (const [id, quote] of Object.entries(state.cached)) incoming[id] = quote
      const cached = activeCache(prefs.rows, incoming)
      writeCache(cached)
      patch({ cached })
      return true
    },
    createGroup(name, stockId = null) {
      const { prefs } = state
      const clean = cleanGroupName(name)
      if (!clean) return null
      if (prefs.groups.length >= MAX_GROUPS) {
        patch({ error: t('error.groupLimit', { count: MAX_GROUPS }) })
        return null
      }
      let label = clean
      let suffix = 2
      while (prefs.groups.some(group => group.name === label)) {
        label = clean.slice(0, MAX_GROUP_NAME - 2) + ' ' + suffix
        suffix += 1
      }
      const id = 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
      const source = prefs.activeGroup
      const groups = [...prefs.groups, { id, name: label, ids: stockId ? [stockId] : [] }].map(group => {
        if (group.id === id) return group
        if (stockId && group.id === source) return { ...group, ids: group.ids.filter(member => member !== stockId) }
        return group
      })
      if (!save({ ...prefs, groups, activeGroup: id })) return null
      return { id, name: label }
    },
    renameGroup(id, name) {
      const { prefs } = state
      const clean = cleanGroupName(name)
      if (!clean || !prefs.groups.some(group => group.id === id)) return false
      let label = clean
      let suffix = 2
      while (prefs.groups.some(group => group.id !== id && group.name === label)) {
        label = clean.slice(0, MAX_GROUP_NAME - 2) + ' ' + suffix
        suffix += 1
      }
      return save({
        ...prefs,
        groups: prefs.groups.map(group => group.id === id ? { ...group, name: label } : group),
      })
    },
    removeGroup(id) {
      const { prefs } = state
      const target = prefs.groups.find(group => group.id === id)
      if (id === DEFAULT_GROUP || !target) return false
      const groups = prefs.groups.filter(group => group.id !== id)
      const remaining = new Set(groups.flatMap(group => group.ids))
      const rows = prefs.rows.filter(row => remaining.has(row.id))
      if (!save({
        ...prefs, groups, rows,
        activeGroup: prefs.activeGroup === id ? DEFAULT_GROUP : prefs.activeGroup,
        pinned: remaining.has(prefs.pinned) ? prefs.pinned : null,
        ticker: prefs.ticker.filter(tick => remaining.has(tick)),
      })) return false
      const cached = activeCache(rows, {})
      const live = { ...state.live }
      for (const row of prefs.rows) if (!remaining.has(row.id)) delete live[row.id]
      writeCache(cached)
      patch({ cached, live })
      return true
    },
    setGroupOrder(ids) {
      const { prefs } = state
      const group = prefs.groups.find(entry => entry.id === prefs.activeGroup)
      if (!group || !Array.isArray(ids)) return false
      const seen = new Set()
      const next = []
      for (const id of ids) {
        if (!group.ids.includes(id) || seen.has(id)) continue
        seen.add(id)
        next.push(id)
      }
      for (const id of group.ids) if (!seen.has(id)) next.push(id)
      return save({ ...prefs, groups: prefs.groups.map(entry => entry.id === group.id ? { ...entry, ids: next } : entry) })
    },    moveGroup(id, offset) {
      const { prefs } = state
      const groups = [...prefs.groups]
      const index = groups.findIndex(group => group.id === id)
      const target = index + offset
      if (index <= 0 || target <= 0 || target >= groups.length) return false
      const [group] = groups.splice(index, 1)
      groups.splice(target, 0, group)
      return save({ ...prefs, groups })
    },
    setActiveGroup(id) {
      const { prefs } = state
      if (prefs.activeGroup === id || !prefs.groups.some(group => group.id === id)) return false
      return save({ ...prefs, activeGroup: id })
    },
    moveToGroup(stockId, groupId) {
      const { prefs } = state
      const source = prefs.groups.find(group => group.id === prefs.activeGroup)
      const target = prefs.groups.find(group => group.id === groupId)
      if (!source || !target || source.id === target.id) return false
      if (!source.ids.includes(stockId)) return false
      const groups = prefs.groups.map(group => {
        if (group.id === target.id) {
          return group.ids.includes(stockId) ? group : { ...group, ids: [...group.ids, stockId] }
        }
        if (group.id === source.id) return { ...group, ids: group.ids.filter(member => member !== stockId) }
        return group
      })
      return save({ ...prefs, groups })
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
      const group = prefs.groups.find(item => item.ids.includes(id))
      if (!group) return
      const index = group.ids.indexOf(id)
      const target = index + offset
      if (index < 0 || target < 0 || target >= group.ids.length) return
      const ids = [...group.ids]
      const [moved] = ids.splice(index, 1)
      ids.splice(target, 0, moved)
      save({ ...prefs, groups: prefs.groups.map(item => item.id === group.id ? { ...item, ids } : item) })
    },
    moveTo(id, index) {
      const { prefs } = state
      const group = prefs.groups.find(item => item.ids.includes(id))
      if (!group) return
      const from = group.ids.indexOf(id)
      const target = Math.max(0, Math.min(group.ids.length - 1, index))
      if (from < 0 || from === target) return
      const ids = [...group.ids]
      const [moved] = ids.splice(from, 1)
      ids.splice(target, 0, moved)
      save({ ...prefs, groups: prefs.groups.map(item => item.id === group.id ? { ...item, ids } : item) })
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
      const { rows, groups, activeGroup, ticker, pinned, settings: values } = state.prefs
      return {
        version: 2,
        rows: rows.map(row => ({ id: row.id, name: row.name, ...(Number.isFinite(row.addedAt) ? { addedAt: row.addedAt } : {}) })),
        groups: groups.map(group => ({ id: group.id, name: group.name, ids: [...group.ids] })),
        activeGroup,
        ticker, pinned, settings: values,
      }
    },
    importPrefs(payload) {
      const items = parseImport(payload)
      if (!items) return null
      const { prefs } = state
      const rows = [...prefs.rows]
      const known = new Set(rows.map(row => row.id))
      const addedIds = []
      let added = 0
      let skipped = 0
      for (const item of items) {
        if (rows.length >= MAX_SYMBOLS) { skipped += 1; continue }
        const tick = symbol(typeof item === 'string' ? item : item?.id)
        if (!tick || known.has(tick.id)) { skipped += 1; continue }
        rows.push({ ...tick, name: cleanName(typeof item === 'string' ? '' : item?.name), addedAt: Number.isFinite(item?.addedAt) ? item.addedAt : Date.now() })
        known.add(tick.id)
        addedIds.push(tick.id)
        added += 1
      }
      if (added) {
        const groups = prefs.groups.map(group => group.id === prefs.activeGroup
          ? { ...group, ids: [...group.ids, ...addedIds] }
          : group)
        if (!save({ ...prefs, rows, groups })) return { added: 0, skipped: skipped + added }
      }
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
