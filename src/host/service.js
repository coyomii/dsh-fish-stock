import { LIMITS, MAX_SYMBOLS, symbol } from '../shared/model.js'
import { createProviders, FEED_NAMES, FeedError, MARKET_FEEDS } from './providers.js'

function cachePut(cache, key, value, max) {
  cache.delete(key)
  cache.set(key, value)
  if (cache.size > max) cache.delete(cache.keys().next().value)
}

function quoteIsNewer(previous, candidate) {
  if (!previous) return true
  if (previous.quoteAt !== null && (candidate.quoteAt === null || candidate.quoteAt < previous.quoteAt)) return false
  return candidate.fetchedAt >= previous.fetchedAt
}

export function createQuoteService({ feeds = createProviders(), now = Date.now, limits = LIMITS, logger } = {}) {
  const { batchSize, minFetchAge, cacheLimit, searchCacheSize } = limits
  const lifetime = new AbortController()
  const groups = new Map(FEED_NAMES.map(name => [name, {
    cache: new Map(), attempted: new Map(), tail: Promise.resolve(),
    nextRequest: 0, failures: 0, error: null,
  }]))
  const searchCache = new Map()
  const searching = new Map()

  async function fetchBatch(name, state, batch) {
    const started = now()
    let fetched
    try {
      fetched = await feeds.quotes(name, batch, lifetime.signal)
    } catch (error) {
      logger?.warn?.(`[stock-watch] ${name} failed code=${error instanceof FeedError ? error.code : 'network'} batch=${batch.length} ms=${now() - started}`)
      throw error
    }
    logger?.debug?.(`[stock-watch] ${name} rows=${fetched.length} batch=${batch.length} ms=${now() - started}`)
    const byId = new Map(fetched.map(item => [item.id, item]))
    for (const tick of batch) {
      const row = byId.get(tick.id)
      const prev = state.cache.get(tick.id)
      cachePut(state.attempted, tick.id, {
        time: now(),
        state: row?.halted ? 'halted' : row?.last !== null && row?.last !== undefined ? 'ready' : 'no-quote',
      }, cacheLimit)
      if (row?.last !== null && row?.last !== undefined && quoteIsNewer(prev, row)) {
        cachePut(state.cache, tick.id, row, cacheLimit)
      }
    }
  }

  async function getMarket(name, ticks, signal) {
    if (!ticks.length) return { rows: [], issue: null }
    const state = groups.get(name)
    const job = state.tail.then(async () => {
      signal?.throwIfAborted()
      lifetime.signal.throwIfAborted()
      const due = ticks.filter(t => now() - (state.attempted.get(t.id)?.time ?? -Infinity) >= minFetchAge)
      if (due.length && now() >= state.nextRequest) {
        try {
          for (let i = 0; i < due.length; i += batchSize) await fetchBatch(name, state, due.slice(i, i + batchSize))
          state.error = null
          state.failures = 0
        } catch (error) {
          if (lifetime.signal.aborted) throw error
          state.error = error instanceof FeedError ? error.code : 'network'
          state.failures += 1
          state.nextRequest = now() + Math.max(error.retryAfter || 0, Math.min(120_000, 5000 * 2 ** state.failures))
        }
      }
      return {
        rows: ticks.map(tick => ({
          id: tick.id,
          quote: state.cache.get(tick.id) ?? null,
          state: state.error ? 'provider-error' : state.attempted.get(tick.id)?.state ?? 'no-quote',
        })),
        issue: state.error ? { provider: name, code: state.error, retryAt: state.nextRequest } : null,
      }
    })
    state.tail = job.catch(() => {})
    return job
  }

  return {
    async quotes(ids, signal) {
      if (!Array.isArray(ids) || ids.length > MAX_SYMBOLS) throw new Error('Invalid symbol list')
      const ticks = new Map()
      for (const id of ids) {
        const tick = symbol(id)
        if (!tick) throw new Error('Invalid symbol')
        ticks.set(tick.id, tick)
      }
      const buckets = new Map()
      for (const tick of ticks.values()) {
        const feed = MARKET_FEEDS[tick.market]
        if (!buckets.has(feed)) buckets.set(feed, [])
        buckets.get(feed).push(tick)
      }
      const results = await Promise.all([...buckets].map(([feed, batch]) => getMarket(feed, batch, signal)))
      return {
        rows: results.flatMap(item => item.rows),
        issues: results.flatMap(item => item.issue ? [item.issue] : []),
      }
    },
    async search(query, signal) {
      signal?.throwIfAborted()
      lifetime.signal.throwIfAborted()
      const key = query.trim().toLowerCase()
      if (!key || key.length > 48) return { matches: [], issue: null }
      const cached = searchCache.get(key)
      if (cached && now() < cached.until) return cached.payload
      if (!searching.has(key)) {
        if (searching.size >= 3) return { matches: [], issue: 'busy' }
        const request = feeds.search(key, lifetime.signal).then(matches => {
          const payload = { matches, issue: null }
          cachePut(searchCache, key, { until: now() + 60_000, payload }, searchCacheSize)
          return payload
        }).catch(error => ({ matches: [], issue: error instanceof FeedError ? error.code : 'network' }))
          .finally(() => searching.delete(key))
        searching.set(key, request)
      }
      return searching.get(key)
    },
    dispose() { lifetime.abort() },
  }
}
