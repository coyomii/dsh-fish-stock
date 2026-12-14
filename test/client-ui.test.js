import assert from 'node:assert/strict'
import test from 'node:test'
import { compactCount, MAX_SYMBOLS, symbol } from '../src/shared/model.js'
import { createQuoteService } from '../src/host/service.js'
import { MARKET_FEEDS, FEED_NAMES } from '../src/host/providers.js'
import { createStore, parseImport, PREFS, RECENTS, STATS } from '../src/client/state.js'
import { quoteStatus, quoteTimeLabel, sameSession, shouldFlash, summarizeQuotes } from '../src/client/view.js'

const time = Date.parse('2026-12-04T10:30:00+08:00')
const duringSession = changedAt => changedAt
const item = symbol('sh600519')
const hk = symbol('hk700')

function memoryStorage(seed = {}) {
  const values = new Map(Object.entries(seed))
  return { values, getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) }
}

function quote(last, quoteAt = time) {
  return { id: item.id, name: '贵州茅台', last, previousClose: 100, open: 100, quoteAt, fetchedAt: time, provider: 'sina', halted: false }
}

test('status tokens cover the states the panel renders', () => {
  const at = duringSession(time)
  assert.equal(quoteStatus(item, quote(101), 'halted', at, 10), 'halted')
  assert.equal(quoteStatus(item, quote(101), 'provider-error', at, 10), 'cached')
  assert.equal(quoteStatus(item, null, 'provider-error', at, 10), 'sourceError')
  assert.equal(quoteStatus(item, quote(101), 'no-quote', at, 10), 'cached')
  assert.equal(quoteStatus(item, null, 'no-quote', at, 10), 'noTrade')
  assert.equal(quoteStatus(item, null, undefined, at, 10), 'pending')
  assert.equal(quoteStatus(item, quote(101), 'ready', at, 10), null)
  assert.equal(quoteStatus(item, { ...quote(101), quoteAt: null }, 'ready', at, 10), 'unknownTime')
  assert.equal(quoteStatus(item, quote(101, at - 120_000), 'ready', at, 10), 'stale')
  assert.equal(quoteStatus(item, quote(101, at - 30_000), 'ready', at, 10), null)
})

test('only a real price change flashes', () => {
  assert.equal(shouldFlash(100, 101), true)
  assert.equal(shouldFlash(100, 100), false)
  assert.equal(shouldFlash(null, 101), false)
  assert.equal(shouldFlash(undefined, 101), false)
  assert.equal(shouldFlash(101, null), false)
})

test('the session boundary is not treated as a stale quote', () => {
  const beforeClose = Date.parse('2026-12-04T15:01:00+08:00')
  assert.equal(quoteStatus(item, quote(101, Date.parse('2026-12-04T14:59:00+08:00')), 'ready', beforeClose, 10), 'closed')
})

test('a quote carried across the close reports a closed market, not cached data', () => {
  const beforeOpen = Date.parse('2026-12-07T09:02:00+08:00')
  assert.equal(quoteStatus(item, quote(101), undefined, beforeOpen, 10), 'closed')
  assert.equal(quoteStatus(item, quote(101), 'no-quote', beforeOpen, 10), 'closed')
  assert.equal(quoteStatus(item, quote(101), 'provider-error', beforeOpen, 10), 'closed')
  const duringSession = Date.parse('2026-12-07T10:30:00+08:00')
  assert.equal(quoteStatus(item, quote(101), undefined, duringSession, 10), 'cached')
})

test('a change from an earlier session is not presented as today\'s', () => {
  const beforeOpen = Date.parse('2026-12-07T09:02:00+08:00')
  const fridayClose = Date.parse('2026-12-04T15:00:00+08:00')
  assert.equal(sameSession(fridayClose, beforeOpen), false)
  assert.equal(sameSession(beforeOpen, beforeOpen), true)
  assert.equal(sameSession(Date.parse('2026-12-07T00:30:00+08:00'), Date.parse('2026-12-06T23:30:00+08:00')), false)
  assert.equal(sameSession(NaN, beforeOpen), false)
})

test('quote times stay short for today and carry the date for an older session', () => {
  const now = Date.parse('2026-12-07T10:18:42+08:00')
  assert.equal(quoteTimeLabel(Date.parse('2026-12-07T10:18:33+08:00'), now), '10:18:33')
  assert.equal(quoteTimeLabel(Date.parse('2026-12-04T15:00:00+08:00'), now), '12/04 15:00:00')
  assert.equal(quoteTimeLabel(NaN, now), '—')
})

test('import accepts an exported document, a bare array or a code list', () => {
  assert.deepEqual(parseImport('["SH.600519","HK.00700"]'), ['SH.600519', 'HK.00700'])
  assert.deepEqual(parseImport('{"version":1,"rows":[{"id":"SH.600519","name":"x"}]}'), [{ id: 'SH.600519', name: 'x' }])
  assert.deepEqual(parseImport('SH.600519\nHK.00700, sz000001'), [{ id: 'SH.600519' }, { id: 'HK.00700' }, { id: 'sz000001' }])
  assert.equal(parseImport('{oops'), null)
  assert.deepEqual(parseImport('   '), [])
  assert.equal(parseImport(42), null)
})

test('import merges new symbols, skips duplicates and stops at the cap', () => {
  const storage = memoryStorage()
  const store = createStore(storage)
  store.add(item)
  const result = store.importPrefs(JSON.stringify({
    rows: [{ id: 'SH.600519', name: '贵州茅台' }, { id: 'HK.00700', name: '腾讯控股' }, { id: 'bad', name: 'x' }],
  }))
  assert.deepEqual(result, { added: 1, skipped: 2 })
  assert.equal(store.get().prefs.rows.length, 2)
  assert.equal(store.get().prefs.rows[1].name, '腾讯控股')
  assert.equal(store.importPrefs('{oops'), null)

  const full = createStore(memoryStorage())
  const many = Array.from({ length: MAX_SYMBOLS + 5 }, (_, index) => 'SZ.' + String(index + 1).padStart(6, '0'))
  const capped = full.importPrefs(many.join('\n'))
  assert.equal(capped.added, MAX_SYMBOLS)
  assert.equal(capped.skipped, 5)
  assert.equal(full.get().prefs.rows.length, MAX_SYMBOLS)
})

test('export carries the watchlist, groups, pins and preferences', () => {
  const store = createStore(memoryStorage())
  store.add(item)
  store.add(hk)
  store.toggleTicker(hk.id)
  store.pin(item.id)
  store.configure({ interval: 15 })
  const exported = store.exportPrefs()
  assert.equal(exported.version, 2)
  assert.deepEqual(exported.rows.map(row => row.id), [item.id, hk.id])
  assert.deepEqual(exported.groups.map(group => group.id), ['default'])
  assert.deepEqual(exported.groups[0].ids, [item.id, hk.id])
  assert.equal(exported.activeGroup, 'default')
  assert.deepEqual(exported.ticker, [hk.id])
  assert.equal(exported.pinned, item.id)
  assert.equal(exported.settings.interval, 15)
})

test('moving to an index reorders the active group', () => {
  const store = createStore(memoryStorage())
  const third = symbol('SZ.000001')
  store.add(item)
  store.add(hk)
  store.add(third)
  store.moveTo(third.id, 0)
  assert.deepEqual(store.get().prefs.groups[0].ids, [third.id, item.id, hk.id])
  store.moveTo(item.id, 99)
  assert.deepEqual(store.get().prefs.groups[0].ids, [third.id, hk.id, item.id])

  store.toggleTicker(item.id)
  store.toggleTicker(hk.id)
  store.moveTickerTo(hk.id, -5)
  assert.deepEqual(store.get().prefs.ticker, [hk.id, item.id])
})

test('local statistics survive a reload', () => {
  const storage = memoryStorage()
  const store = createStore(storage)
  store.noteOpen()
  store.noteRefresh(true)
  store.noteRefresh(false)
  assert.deepEqual(store.get().stats, { opened: 1, refreshes: 2, failures: 1 })
  assert.deepEqual(JSON.parse(storage.values.get(STATS)), { opened: 1, refreshes: 2, failures: 1 })
  const reloaded = createStore(storage)
  assert.deepEqual(reloaded.get().stats, { opened: 1, refreshes: 2, failures: 1 })
})

test('every supported market maps to a configured feed', () => {
  assert.deepEqual([...FEED_NAMES].sort(), ['sina', 'tencent'])
  for (const market of ['SH', 'SZ', 'BJ']) assert.equal(MARKET_FEEDS[market], 'sina')
  assert.equal(MARKET_FEEDS.HK, 'tencent')
  assert.equal(symbol('SH.000001').market in MARKET_FEEDS, true)
  assert.equal(symbol('SZ.000001').market in MARKET_FEEDS, true)
  assert.equal(symbol('BJ.430047').market in MARKET_FEEDS, true)
  assert.equal(symbol('HK.00700').market in MARKET_FEEDS, true)
})

test('quotes only reach the feed that owns their market', async () => {
  const calls = []
  const service = createQuoteService({ now: () => time, feeds: {
    async quotes(name, ticks) {
      calls.push({ name, ids: ticks.map(tick => tick.id) })
      return ticks.map(tick => ({ id: tick.id, name: '', last: 100, quoteAt: time, fetchedAt: time }))
    },
  } })
  try {
    await service.quotes([hk.id])
    assert.deepEqual(calls, [{ name: 'tencent', ids: [hk.id] }])
    calls.length = 0
    await service.quotes([item.id, symbol('SZ.000001').id])
    assert.deepEqual(calls, [{ name: 'sina', ids: [item.id, 'SZ.000001'] }])
  } finally {
    service.dispose()
  }
})

test('the breadth summary counts up, down and flat and skips rows without a quote', () => {
  const rows = [{ id: 'SH.600519' }, { id: 'SZ.000001' }, { id: 'HK.00700' }, { id: 'SH.000001' }, { id: 'SZ.399001' }]
  const cached = {
    'SH.600519': { last: 10, changePct: 1.2 },
    'SZ.000001': { last: 10, changePct: -0.4 },
    'HK.00700': { last: 10, changePct: 0 },
    'SH.000001': { last: 10, changePct: null },
    // SZ.399001 has no quote yet and must not be counted
  }
  assert.deepEqual(summarizeQuotes(rows, cached), { up: 1, down: 1, flat: 2 })
  assert.deepEqual(summarizeQuotes([], {}), { up: 0, down: 0, flat: 0 })
  assert.deepEqual(summarizeQuotes(rows, { 'SH.600519': { last: null } }), { up: 0, down: 0, flat: 0 })
})

test('recently added symbols are remembered, deduplicated and capped', () => {
  const storage = memoryStorage()
  const store = createStore(storage)
  store.add({ id: 'SH.600519', name: '贵州茅台' })
  store.add({ id: 'SZ.000001', name: '平安银行' })
  assert.deepEqual(store.get().recents.map(item => item.id), ['SZ.000001', 'SH.600519'])
  store.remove('SH.600519')
  store.add({ id: 'SH.600519', name: '贵州茅台' })
  assert.deepEqual(store.get().recents.map(item => item.id), ['SH.600519', 'SZ.000001'])
  assert.equal(JSON.parse(storage.getItem(RECENTS)).length, 2)
  for (const id of ['SH.600000', 'SZ.000002', 'HK.00700', 'SZ.300750', 'SH.601318']) store.add({ id })
  assert.equal(store.get().recents.length, 6)
  assert.equal(store.get().recents[0].id, 'SH.601318')
  store.clearRecents()
  assert.equal(store.get().recents.length, 0)
  assert.equal(storage.getItem(RECENTS), '[]')
})

test('volume and turnover shorten to 亿 and 万', () => {
  assert.equal(compactCount(3253481878), '32.53亿')
  assert.equal(compactCount(6101428124), '61.01亿')
  assert.equal(compactCount(3977347), '397.73万')
  assert.equal(compactCount(1234), '1234')
  assert.equal(compactCount(0), '—')
  assert.equal(compactCount(null), '—')
})

test('the composer quote visibility persists across reloads', () => {
  const storage = memoryStorage()
  const store = createStore(storage)
  store.configure({ showTicker: false })
  assert.equal(store.get().prefs.settings.showTicker, false)
  assert.equal(createStore(storage).get().prefs.settings.showTicker, false)
})

test('an unrecognized import leaves the watchlist unchanged', () => {
  const storage = memoryStorage({ [PREFS]: JSON.stringify({ rows: [{ id: 'HK.00700', name: '腾讯控股' }] }) })
  const store = createStore(storage)
  const before = store.get().prefs.rows.map(row => row.id)
  assert.equal(store.importPrefs('{oops'), null)
  assert.equal(store.importPrefs('not a symbol').added, 0)
  assert.deepEqual(store.get().prefs.rows.map(row => row.id), before)
})
test('adding stamps addedAt and a reload keeps it', () => {
  const storage = memoryStorage()
  const store = createStore(storage)
  store.add(item)
  const stamp = store.get().prefs.rows[0].addedAt
  assert.ok(Number.isFinite(stamp))
  assert.equal(createStore(storage).get().prefs.rows[0].addedAt, stamp)
})
test('the pre-rename storage key still loads and new writes use the new key', () => {
  const legacy = 'dsh-stock-watch/preferences-v1'
  const storage = memoryStorage({ [legacy]: JSON.stringify({ rows: [{ id: 'SH.600519', name: '贵州茅台' }] }) })
  const store = createStore(storage)
  assert.deepEqual(store.get().prefs.rows.map(row => row.id), ['SH.600519'])
  store.add({ id: 'HK.00700', name: '腾讯控股' })
  const written = JSON.parse(storage.getItem(PREFS))
  assert.deepEqual(written.rows.map(row => row.id), ['SH.600519', 'HK.00700'])
  assert.equal(storage.getItem(legacy), JSON.stringify({ rows: [{ id: 'SH.600519', name: '贵州茅台' }] }))
})