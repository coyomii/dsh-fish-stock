import assert from 'node:assert/strict'
import test from 'node:test'
import { LIMITS, limitsOf } from '../src/shared/model.js'
import { createQuoteService } from '../src/host/service.js'
import { remote } from '../src/shared/remote.js'
import { remote as clientRemote } from '../src/client/remote-client.js'
import { createStore } from '../src/client/state.js'

const feeds = { async quotes() { return [] }, async search() { return [] } }

test('both faces describe exactly the endpoints the Host service implements', () => {
  const service = createQuoteService({ feeds })
  try {
    const host = new Map(remote.descriptors.map(descriptor => [descriptor.id, descriptor]))
    const client = new Map(clientRemote.descriptors.map(descriptor => [descriptor.id, descriptor]))
    assert.deepEqual([...host.keys()].sort(), [
      'dsh-stock-watch#stockWatch/quotes',
      'dsh-stock-watch#stockWatch/search',
    ])
    for (const [id, descriptor] of host) {
      assert.equal(typeof service[descriptor.method], 'function', id + ' has no Host method')
      assert.equal(descriptor.service, 'stockWatch')
      assert.equal(descriptor.namespace, 'stockWatch')
      assert.equal(descriptor.invocation.kind, 'direct')
      assert.equal(descriptor.parameters.length, 1)
      assert.equal(descriptor.parameters[0].source, 'json')
      assert.equal(descriptor.cancellation.parameter, 'signal')
      assert.equal(descriptor.parameters[0].codec.mode, 'strict')
      assert.equal(descriptor.result.mode, 'strict')
      const twin = client.get(id)
      assert.ok(twin, 'the Client face is missing ' + id)
      assert.equal(twin.method, descriptor.method)
      assert.equal(twin.parameters[0].name, descriptor.parameters[0].name)
      assert.equal(twin.parameters[0].wire, descriptor.parameters[0].wire)
      assert.equal(twin.parameters[0].codec.mode, 'strict')
      assert.equal(twin.result.mode, 'strict')
    }
  } finally {
    service.dispose()
  }
})

test('host input codecs accept the documented argument shapes and reject others', () => {
  const [quotes, search] = remote.descriptors
  const ids = quotes.parameters[0].codec.create()
  const query = search.parameters[0].codec.create()
  assert.equal(ids.safeParse(['SH.600519', 'HK.00700']).success, true)
  assert.equal(ids.safeParse(['600519']).success, false)
  assert.equal(ids.safeParse([]).success, true)
  assert.equal(ids.safeParse(Array.from({ length: 101 }, () => 'SH.600519')).success, false)
  assert.equal(query.safeParse('茅台').success, true)
  assert.equal(query.safeParse('').success, false)
  assert.equal(query.safeParse('x'.repeat(49)).success, false)
})

test('a failed quote channel keeps the Remote code for the interface', () => {
  const store = createStore({ getItem: () => null, setItem: () => {} })
  store.failed({ code: 'gateway/invocation-unavailable', message: 'no descriptor' })
  const [issue] = store.get().issues
  assert.equal(issue.provider, 'host')
  assert.equal(issue.code, 'gateway/invocation-unavailable')
  assert.equal(issue.detail, 'no descriptor')
  store.failed(undefined)
  assert.equal(store.get().issues[0].code, 'unavailable')
  assert.equal(store.get().issues[0].detail, undefined)
})

test('configured limits are clamped and fall back to the defaults', () => {
  assert.deepEqual(limitsOf(undefined), LIMITS)
  assert.deepEqual(limitsOf({}), LIMITS)
  assert.deepEqual(limitsOf({ batchSize: 0, minFetchAge: -5, cacheLimit: 99_999, searchCacheSize: 8 }), {
    batchSize: 1, minFetchAge: 0, cacheLimit: 5_000, searchCacheSize: 8,
  })
  assert.deepEqual(limitsOf({ batchSize: 'abc' }), LIMITS)
})
