import assert from 'node:assert/strict'
import test from 'node:test'
import { createStore } from '../src/client/state.js'

function memoryStorage() {
  const values = new Map()
  return { values, getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) }
}

const item = { id: 'SH.600519', name: '贵州茅台' }
const hk = { id: 'HK.00700', name: '腾讯控股' }

test('capture + restore brings back a batch removal, its pins, ticker and cached quotes', () => {
  const store = createStore(memoryStorage())
  store.add(item)
  store.add(hk)
  store.pin(item.id)
  store.toggleTicker(hk.id)
  store.accept({ rows: [{ id: item.id, state: 'ready', quote: { last: 3, quoteAt: 1, fetchedAt: 1 } }], issues: [] })
  const snapshot = store.capture()
  store.removeMany([item.id, hk.id], 'all')
  assert.equal(store.get().prefs.rows.length, 0)
  assert.equal(store.get().prefs.pinned, null)
  assert.deepEqual(store.get().prefs.ticker, [])
  assert.equal(store.get().cached[item.id], undefined)
  assert.equal(store.restore(snapshot), true)
  const prefs = store.get().prefs
  assert.deepEqual(prefs.rows.map(row => row.id), [item.id, hk.id])
  assert.deepEqual(prefs.groups[0].ids, [item.id, hk.id])
  assert.equal(prefs.pinned, item.id)
  assert.deepEqual(prefs.ticker, [hk.id])
  assert.equal(store.get().cached[item.id].last, 3)
})

test('capture is a snapshot: later edits do not change it', () => {
  const store = createStore(memoryStorage())
  store.add(item)
  const snapshot = store.capture()
  store.add(hk)
  assert.deepEqual(snapshot.prefs.rows.map(row => row.id), [item.id])
  assert.equal(snapshot.prefs.groups[0].ids.length, 1)
})

test('restore after deleting a group revives the group and its exclusive stocks', () => {
  const store = createStore(memoryStorage())
  store.add(item)
  const group = store.createGroup('科技')
  store.add(hk)
  const snapshot = store.capture()
  assert.equal(store.removeGroup(group.id), true)
  assert.equal(store.get().prefs.rows.length, 1)
  assert.equal(store.restore(snapshot), true)
  assert.equal(store.get().prefs.rows.length, 2)
  assert.equal(store.get().prefs.groups.some(entry => entry.name === '科技'), true)
})
