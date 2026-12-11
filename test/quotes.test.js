import assert from 'node:assert/strict'
import test from 'node:test'
import { displayPct, moves, symbol } from '../src/shared/model.js'
import { createProviders, FeedError, parseSina, parseTencent } from '../src/host/providers.js'
import { marketWindow } from '../src/host/market-clock.js'
import { createQuoteService } from '../src/host/service.js'
import { createStore, PREFS } from '../src/client/state.js'
import { quoteSymbols, chipWidth, gridLayout, gridPlacement, rowsFor } from '../src/client/ticker-layout.js'

const time = Date.parse('2026-12-04T10:27:11+08:00')
const beijing = '2026-12-04T'
const item = symbol('sh600519')
const hk = symbol('hk700')

function sinaLine({ code = 'sh600519', name = '贵州茅台', open = 98, close = 100, last = 102, status = '00', high = 103, low = 97, volume = 1234500, amount = 123456789 } = {}) {
  const fields = Array(33).fill('')
  for (const [key, value] of Object.entries({ 0: name, 1: open, 2: close, 3: last, 4: high, 5: low, 8: volume, 9: amount, 30: '2026-12-04', 31: '10:27:11', 32: status })) fields[key] = value
  return 'var hq_str_' + code + '="' + fields.join(',') + '";'
}

test('symbol identity keeps leading zeros and separates an index from a ticker', () => {
  assert.equal(hk.id, 'HK.00700')
  assert.notEqual(symbol('SH.000001').id, symbol('SZ.000001').id)
  assert.equal(symbol('000001'), null)
  assert.equal(symbol('sz00001'), null)
  assert.equal(symbol('HK.000700'), null)
  assert.equal(symbol('sh600519?other=true'), null)
})

test('moves use the raw previous close, including null, unchanged and negative values', () => {
  assert.deepEqual(moves(0, 10), { change: null, changePct: null })
  assert.deepEqual(moves(10, null), { change: null, changePct: null })
  assert.equal(displayPct(moves(98, 100).changePct), '-2.00%')
  assert.equal(displayPct(moves(102, 100).changePct), '+2.00%')
  assert.equal(displayPct(moves(100, 100).changePct), '0.00%')
  assert.equal(displayPct(null), '—')
})

test('Sina handles multiple lines, dates, no-trade rows and an empty response', () => {
  const rows = parseSina(sinaLine() + '\r\n' + sinaLine({ code: 'sz000001', last: 0, status: '03' }), time + 50)
  assert.equal(rows[0].name, '贵州茅台')
  assert.equal(rows[0].quoteAt, time)
  assert.equal(rows[0].previousClose, 100)
  assert.equal(rows[0].high, 103)
  assert.equal(rows[0].low, 97)
  assert.equal(rows[0].volume, 1234500)
  assert.equal(rows[0].amount, 123456789)
  assert.equal(rows[0].fetchedAt, time + 50)
  assert.equal(rows[1].last, null)
  assert.equal(rows[1].halted, true)
  assert.throws(() => parseSina('<html>unavailable</html>', time), { code: 'format' })
})

test('Sina reads the indicative auction price from the bid book before the open', () => {
  const fields = Array(33).fill('')
  Object.assign(fields, { 0: '原尚股份', 1: '0.000', 2: '21.060', 3: '0.000', 6: '20.200', 7: '20.200', 30: '2026-12-07', 31: '09:20:28' })
  const line = text => 'var hq_str_sh603813="' + fields.join(',') + '";'
  const during = parseSina(line(), Date.parse('2026-12-07T09:20:30+08:00'))[0]
  assert.equal(during.last, 20.2)
  assert.equal(during.previousClose, 21.06)
  assert.ok(Math.abs(during.changePct + 4.0845) < 0.001)

  // Once matched, the auction result appears as 今开; the book may be empty.
  fields[6] = '0.000'
  fields[7] = '0.000'
  fields[1] = '20.200'
  assert.equal(parseSina(line(), Date.parse('2026-12-07T09:26:00+08:00'))[0].last, 20.2)

  // Outside the auction a zero last price stays unknown instead of showing a bid.
  fields[1] = '0.000'
  assert.equal(parseSina(line(), Date.parse('2026-12-07T10:00:00+08:00'))[0].last, null)
})

test('Tencent parses indexed quote fields and isolates missing codes', () => {
  const fields = []
  fields[1] = '腾讯控股'
  fields[3] = '99'
  fields[4] = '100'
  fields[5] = '98'
  fields[30] = '2026/12/04 10:27:11'
  fields[33] = '101'
  fields[34] = '96'
  fields[6] = '1000'
  fields[37] = '100000'
  const rows = parseTencent(JSON.stringify({ r_hk00700: fields }), [hk, symbol('hk00941')], time)
  assert.equal(rows[0].quoteAt, time)
  assert.equal(rows[0].changePct, -1)
  assert.equal(rows[0].high, 101)
  assert.equal(rows[0].low, 96)
  assert.equal(rows[0].volume, 1000)
  assert.equal(rows[0].amount, 100000)
  assert.equal(rows[1].last, null)
  assert.throws(() => parseTencent('{"error":true}', [hk], time), { code: 'format' })
})

test('providers decode GB18030 bytes, normalize search results and preserve rate limit metadata', async () => {
  const gb18030 = Buffer.concat([Buffer.from('var hq_str_sh600519="'), Buffer.from([0xb9, 0xf3, 0xd6, 0xdd, 0xc3, 0xa9, 0xcc, 0xa8]), Buffer.from(',100,99,101";')])
  const fetches = []
  const provider = createProviders(async (url, init) => {
    fetches.push({ url: String(url), init })
    if (String(url).includes('smartbox')) {
      return Response.json({ data: { stock: [['sh', '600519', '贵州茅台'], ['us', 'AAPL', '苹果']] } })
    }
    if (String(url).includes('qt.gtimg.cn')) return new Response(null, { status: 429, headers: { 'Retry-After': '12' } })
    return new Response(gb18030)
  }, () => time)
  const signal = new AbortController().signal
  const quotes = await provider.quotes('sina', [item], signal)
  assert.equal(quotes[0].name, '贵州茅台')
  assert.equal(fetches[0].init.headers.Referer, 'https://finance.sina.com.cn/')
  assert.equal(fetches[0].init.redirect, 'error')
  await assert.rejects(provider.quotes('tencent', [hk], signal), { code: 'rate', retryAfter: 12_000 })
  assert.deepEqual((await provider.search('茅台', signal)).map(row => row.id), ['SH.600519'])
})

test('uses China market times with different mainland and Hong Kong lunch windows', () => {
  assert.equal(marketWindow('SH', Date.parse(beijing + '11:45:00+08:00')), 'break')
  assert.equal(marketWindow('HK', Date.parse(beijing + '11:45:00+08:00')), 'scheduled')
  assert.equal(marketWindow('HK', Date.parse(beijing + '15:40:00+08:00')), 'scheduled')
  assert.equal(marketWindow('SH', Date.parse(beijing + '15:40:00+08:00')), 'outside')
  assert.equal(marketWindow('HK', Date.parse('2026-12-05T10:00:00+08:00')), 'weekend')
})

test('deduplicates concurrent fetches, retains cached quotes and applies independent backoff', async () => {
  let now = time
  let failing = false
  const counts = { sina: 0, tencent: 0 }
  const s = createQuoteService({ now: () => now, feeds: {
    async quotes(name, ticks) {
      counts[name]++
      if (name === 'sina' && failing) throw new FeedError('rate', 20_000)
      return ticks.map(tick => ({ id: tick.id, name: '', last: 100, quoteAt: now, fetchedAt: now }))
    },
  } })
  try {
    const ids = [item.id, hk.id]
    await Promise.all([s.quotes(ids), s.quotes(ids)])
    assert.deepEqual(counts, { sina: 1, tencent: 1 })
    failing = true
    now += 5_000
    const stale = await s.quotes(ids)
    assert.equal(stale.rows[0].state, 'provider-error')
    assert.equal(stale.rows[0].quote.quoteAt, time)
    assert.equal(stale.rows[1].state, 'ready')
    assert.equal(stale.issues[0].retryAt, now + 20_000)
    now += 5_000
    await s.quotes(ids)
    assert.deepEqual(counts, { sina: 2, tencent: 3 })
  } finally {
    s.dispose()
  }
})

test('an older quote never replaces the new cached quote', async () => {
  let now = time
  const s = createQuoteService({ now: () => now, feeds: { async quotes() {
    return [{ id: item.id, last: now === time ? 101 : 99, quoteAt: now === time ? time : time - 100, fetchedAt: now }]
  } } })
  try {
    assert.equal((await s.quotes([item.id])).rows[0].quote.last, 101)
    now += 5_000
    assert.equal((await s.quotes([item.id])).rows[0].quote.last, 101)
  } finally {
    s.dispose()
  }
})

test('disposal cancels upstream work', async () => {
  let started
  const ready = new Promise(resolve => { started = resolve })
  const s = createQuoteService({ feeds: {
    quotes(_name, _ticks, signal) {
      started()
      return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }))
    },
  } })
  const pending = s.quotes([item.id])
  await ready
  s.dispose()
  await assert.rejects(pending, { name: 'AbortError' })
})

test('keeps watchlist order, pin and quotes after reload and surfaces failed writes', () => {
  const values = new Map()
  let fail = false
  const disk = {
    getItem: key => values.get(key),
    setItem: (key, value) => { if (fail) throw new Error('quota'); values.set(key, value) },
  }
  const store = createStore(disk)
  assert.equal(store.add(item), true)
  assert.equal(store.add(item), false)
  assert.equal(store.add(hk), true)
  store.pin(hk.id)
  store.move(hk.id, -1)
  store.configure({ interval: 15 })
  store.accept({ rows: [{ id: item.id, state: 'ready', quote: { last: 3, quoteAt: time, fetchedAt: time } }], issues: [] })
  store.accept({ rows: [{ id: item.id, state: 'provider-error', quote: null }], issues: [] })
  let reloaded = createStore(disk)
  assert.equal(reloaded.get().prefs.groups[0].ids[0], hk.id)
  assert.equal(reloaded.get().prefs.pinned, hk.id)
  assert.equal(reloaded.get().prefs.settings.interval, 15)
  assert.equal(reloaded.get().cached[item.id].last, 3)
  fail = true
  assert.equal(reloaded.remove(hk.id), false)
  assert.equal(reloaded.get().prefs.pinned, hk.id)
  assert.ok(reloaded.get().error)
  fail = false
  assert.equal(reloaded.remove(hk.id), true)
  reloaded = createStore(disk)
  assert.equal(reloaded.get().prefs.pinned, null)
})

test('ticker preferences upgrade the old watchlist, preserve order and prune deletions', () => {
  const values = new Map([[PREFS, JSON.stringify({ rows: [item, hk], pinned: hk.id })]])
  const disk = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) }
  const store = createStore(disk)
  assert.deepEqual(store.get().prefs.ticker, [])
  store.toggleTicker(item.id)
  store.toggleTicker(hk.id)
  store.toggleTicker('SH.000001')
  store.moveTicker(hk.id, -1)
  store.moveTicker(hk.id, -1)
  store.moveTicker(item.id, 1)
  const reloaded = createStore(disk)
  assert.deepEqual(reloaded.get().prefs.ticker, [hk.id, item.id])
  assert.equal(reloaded.get().prefs.pinned, hk.id)
  reloaded.toggleTicker(item.id)
  assert.deepEqual(reloaded.get().prefs.ticker, [hk.id])
  reloaded.remove(hk.id)
  assert.deepEqual(reloaded.get().prefs.ticker, [])
  assert.equal(reloaded.get().prefs.pinned, null)
})

test('quote demand narrows to fixed symbols when the side panel is hidden', () => {
  const prefs = { rows: [item, hk], ticker: [hk.id] }
  assert.deepEqual(quoteSymbols(prefs, true, true), [item.id, hk.id])
  assert.deepEqual(quoteSymbols(prefs, true, false), [item.id, hk.id])
  assert.deepEqual(quoteSymbols(prefs, false, true), [hk.id])
  assert.deepEqual(quoteSymbols(prefs, false, false), [])
})

test('the ticker fills a right-aligned grid and reports overflow separately', () => {
  const widths = count => Array.from({ length: count }, () => 110)
  assert.deepEqual(gridLayout(widths(9), { available: 400, rows: 3, gap: 6 }),
    { show: 9, over: false, columns: 3, rows: 3 })
  // Two rows hold six chips; the seventh is reported as overflow.
  assert.deepEqual(gridLayout(widths(9), { available: 400, rows: 2, gap: 6 }),
    { show: 6, over: true, columns: 3, rows: 2 })
  assert.deepEqual(gridLayout(widths(7), { available: 370, rows: 2, gap: 6 }),
    { show: 6, over: true, columns: 3, rows: 2 })
  assert.deepEqual(gridLayout(widths(9), { available: 300, rows: 2, gap: 6 }),
    { show: 2, over: true, columns: 2, rows: 1 })
  assert.deepEqual(gridLayout(widths(3), { available: 40, rows: 2, gap: 6 }),
    { show: 0, over: true, columns: 1, rows: 1 })
  assert.deepEqual(gridLayout(widths(3), { available: 400, rows: 1, gap: 6 }),
    { show: 3, over: false, columns: 3, rows: 1 })
})

test('chips take explicit row-major cells beside the badge column', () => {
  assert.deepEqual(gridPlacement(0, 3), { row: 1, column: 1 })
  assert.deepEqual(gridPlacement(2, 3), { row: 1, column: 3 })
  assert.deepEqual(gridPlacement(3, 3), { row: 2, column: 1 })
  assert.deepEqual(gridPlacement(5, 3), { row: 2, column: 3 })
  assert.deepEqual(gridPlacement(6, 3), { row: 3, column: 1 })
  assert.deepEqual(gridPlacement(1, 1), { row: 2, column: 1 })
})

test('chip rows are capped at two by the measured header height', () => {
  assert.deepEqual(rowsFor(96), { rows: 2, height: 26, gap: 6 })
  assert.deepEqual(rowsFor(84), { rows: 2, height: 26, gap: 6 })
  assert.deepEqual(rowsFor(70), { rows: 2, height: 26, gap: 6 })
  assert.deepEqual(rowsFor(60), { rows: 1, height: 26, gap: 6 })
  assert.deepEqual(rowsFor(NaN), { rows: 1, height: 26, gap: 6 })
})

test('chip width follows its label so short names are not clipped', () => {
  assert.equal(chipWidth('茅台', '-0.50%'), 104)
  assert.equal(chipWidth('上证指数', '0.00%'), 112)
  assert.equal(chipWidth('贵州茅台', '-9.15%'), 118)
  assert.equal(chipWidth('一个特别特别长的股票名称', '0.00%'), 150)
  assert.ok(chipWidth('腾讯控股', '-0.59%') > chipWidth('茅台', '-0.59%'))
})
