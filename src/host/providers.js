import { cleanName, moves, symbol } from '../shared/model.js'
import { isAuction } from './market-clock.js'

const ENDPOINTS = {
  sina: 'https://hq.sinajs.cn/list=',
  tencent: 'https://qt.gtimg.cn/q=',
  search: 'https://proxy.finance.qq.com/ifzqgtimg/appstock/smartbox/search/get',
}
const MAX_BYTES = 512 * 1024

/** Market to upstream feed; adding a market is one entry here plus its parser. */
export const MARKET_FEEDS = { SH: 'sina', SZ: 'sina', BJ: 'sina', HK: 'tencent' }

/** Feed names in a stable order, derived from the market map. */
export const FEED_NAMES = [...new Set(Object.values(MARKET_FEEDS))]

export class FeedError extends Error {
  constructor(code, retryAfter = 0) {
    super(code)
    this.code = code
    this.retryAfter = retryAfter
  }
}

const positive = value => {
  const number = Number(value)
  return Number.isFinite(number) && number > 0 ? number : null
}

function quoteTime(text) {
  const match = /^(\d{4})[-/](\d{2})[-/](\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/.exec(text)
  if (!match) return null
  const [, y, m, d, h, min, s] = match
  const time = Date.parse(y + '-' + m + '-' + d + 'T' + h + ':' + min + ':' + s + '+08:00')
  return Number.isFinite(time) ? time : null
}

function record(id, name, last, previousClose, open, at, provider, fetchedAt, halted = false, stats = null) {
  return {
    id, name: cleanName(name), last, previousClose, open, quoteAt: at, fetchedAt, provider, halted,
    high: stats?.high ?? null, low: stats?.low ?? null,
    volume: stats?.volume ?? null, amount: stats?.amount ?? null,
    ...moves(last, previousClose),
  }
}

export function parseSina(body, fetchedAt) {
  const matches = [...body.matchAll(/(?:var\s+)?hq_str_((?:sh|sz|bj)\d{6})\s*=\s*"([^"]*)"/gi)]
  if (!matches.length) throw new FeedError('format')
  return matches.flatMap(match => {
    const tick = symbol(match[1])
    const f = match[2].split(',')
    // One truncated or vendor-specific row must not poison the whole batch.
    if (!tick || f.length < 4) return []
    const at = quoteTime(f[30] + ' ' + f[31])
    const last = positive(f[3])
    // During the call auction Sina keeps the last price at 0 and publishes the
    // indicative price in the bid/ask book; after the match it moves to 今开.
    const indicative = last === null && isAuction(tick.market, at)
      ? positive(f[6]) ?? positive(f[7]) ?? positive(f[1])
      : null
    return [record(tick.id, f[0], last ?? indicative, positive(f[2]), positive(f[1]),
      at, 'sina', fetchedAt, f[32] === '03', {
        high: positive(f[4]), low: positive(f[5]), volume: positive(f[8]), amount: positive(f[9]),
      })]
  })
}

export function parseTencent(body, expected, fetchedAt) {
  let data
  try { data = JSON.parse(body) } catch { throw new FeedError('format') }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new FeedError('format')
  const rows = expected.map(tick => {
    const fields = data['r_hk' + tick.code]
    return Array.isArray(fields)
      ? record(tick.id, fields[1], positive(fields[3]), positive(fields[4]), positive(fields[5]),
        quoteTime(fields[30]), 'tencent', fetchedAt, false, {
          high: positive(fields[33]), low: positive(fields[34]),
          volume: positive(fields[6]), amount: positive(fields[37]),
        })
      : record(tick.id, '', null, null, null, null, 'tencent', fetchedAt)
  })
  if (Object.keys(data).length && !Object.keys(data).some(key => /^r_hk\d{5}$/i.test(key))) {
    throw new FeedError('format')
  }
  return rows
}

function retryDelay(value, now) {
  if (!value) return 0
  const seconds = Number(value)
  return Math.max(0, Number.isFinite(seconds) ? seconds * 1000 : (Date.parse(value) || now) - now)
}

async function readText(fetcher, url, encoding, headers, signal) {
  const timeout = AbortSignal.timeout(6500)
  const combined = AbortSignal.any([signal, timeout])
  try {
    const response = await fetcher(url, { headers, signal: combined, redirect: 'error' })
    if (!response.ok) {
      await response.body?.cancel().catch(() => {})
      if (response.status === 429) throw new FeedError('rate', retryDelay(response.headers.get('Retry-After'), Date.now()))
      throw new FeedError('http')
    }
    const reader = response.body?.getReader()
    if (!reader) throw new FeedError('format')
    const decoder = new TextDecoder(encoding, { fatal: true })
    let size = 0
    let body = ''
    try {
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        size += value.byteLength
        if (size > MAX_BYTES) throw new FeedError('format')
        body += decoder.decode(value, { stream: true })
      }
      return body + decoder.decode()
    } catch (error) {
      await reader.cancel().catch(() => {})
      if (error instanceof TypeError && !combined.aborted) throw new FeedError('format')
      throw error
    } finally {
      reader.releaseLock()
    }
  } catch (error) {
    if (error instanceof FeedError) throw error
    if (signal.aborted) throw new FeedError('cancelled')
    throw new FeedError(timeout.aborted ? 'timeout' : 'network')
  }
}

export function createProviders(fetcher = globalThis.fetch, now = Date.now) {
  const clientHeaders = { 'User-Agent': 'Mozilla/5.0' }
  return {
    async quotes(provider, instruments, signal) {
      const codes = instruments.map(tick => tick.market.toLowerCase() + tick.code)
      if (provider === 'sina') {
        const url = ENDPOINTS.sina + codes.join(',')
        const text = await readText(fetcher, url, 'gb18030', { ...clientHeaders, Referer: 'https://finance.sina.com.cn/' }, signal)
        return parseSina(text, now())
      }
      const url = new URL(ENDPOINTS.tencent)
      url.search = new URLSearchParams({ q: codes.map(code => 'r_' + code).join(','), fmt: 'json' })
      const text = await readText(fetcher, url, 'gbk', clientHeaders, signal)
      return parseTencent(text, instruments, now())
    },
    async search(query, signal) {
      const url = new URL(ENDPOINTS.search)
      url.searchParams.set('q', query)
      const body = await readText(fetcher, url, 'utf-8', clientHeaders, signal)
      let data
      try { data = JSON.parse(body) } catch { throw new FeedError('format') }
      if (!Array.isArray(data?.data?.stock)) {
        if (data?.code === 0 && data?.data && !data.data.stock) return []
        throw new FeedError('format')
      }
      const results = new Map()
      for (const fields of data.data.stock) {
        if (!Array.isArray(fields)) continue
        const tick = symbol(String(fields[0]) + '.' + String(fields[1]))
        if (tick && results.size < 15) results.set(tick.id, { ...tick, name: cleanName(fields[2]) })
      }
      return [...results.values()]
    },
  }
}
