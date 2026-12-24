import assert from 'node:assert/strict'
import test from 'node:test'
import { DEFAULT_GROUP, PREFS, createStore } from '../src/client/state.js'

function memoryStorage(seed = {}) {
  const values = new Map(Object.entries(seed))
  return { values, getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) }
}

const item = { id: 'SH.600519', name: '贵州茅台' }
const hk = { id: 'HK.00700', name: '腾讯控股' }
const third = { id: 'SZ.000001', name: '平安银行' }

test('old single-list preferences migrate into the default group', () => {
  const storage = memoryStorage({
    [PREFS]: JSON.stringify({
      rows: [item, hk], ticker: [hk.id], pinned: item.id, settings: { interval: 15, upColor: 'green' },
    }),
  })
  const prefs = createStore(storage).get().prefs
  assert.deepEqual(prefs.groups.map(group => group.id), [DEFAULT_GROUP])
  assert.deepEqual(prefs.groups[0].ids, [item.id, hk.id])
  assert.equal(prefs.activeGroup, DEFAULT_GROUP)
  assert.deepEqual(prefs.ticker, [hk.id])
  assert.equal(prefs.pinned, item.id)
  assert.equal(prefs.settings.upColor, 'green')
})

test('membership is unique, the default group sorts first and unknown ids drop', () => {
  const storage = memoryStorage({
    [PREFS]: JSON.stringify({
      rows: [item, hk, third],
      groups: [
        { id: 'g1', name: '科技', ids: [item.id, item.id, 'SH.999999'] },
        { id: 'g2', name: '港股', ids: [hk.id] },
        { id: DEFAULT_GROUP, name: '', ids: [third.id] },
      ],
      activeGroup: 'g1',
    }),
  })
  const prefs = createStore(storage).get().prefs
  assert.deepEqual(prefs.groups.map(group => group.id), [DEFAULT_GROUP, 'g1', 'g2'])
  assert.deepEqual(prefs.groups[0].ids, [third.id])
  assert.deepEqual(prefs.groups[1].ids, [item.id])
  assert.equal(prefs.activeGroup, 'g1')
})

test('rows outside every group fall back into the default group', () => {
  const storage = memoryStorage({
    [PREFS]: JSON.stringify({ rows: [item, hk], groups: [{ id: 'g1', name: '科技', ids: [item.id] }] }),
  })
  const prefs = createStore(storage).get().prefs
  assert.deepEqual(prefs.groups[0].ids, [hk.id])
})

test('creating a group switches to it and new symbols land there', () => {
  const store = createStore(memoryStorage())
  const created = store.createGroup('科技')
  assert.ok(created?.id)
  assert.equal(store.get().prefs.activeGroup, created.id)
  assert.equal(store.createGroup('   '), null)
  store.add(item)
  const prefs = store.get().prefs
  assert.deepEqual(prefs.groups.find(group => group.id === created.id).ids, [item.id])
  assert.deepEqual(prefs.groups[0].ids, [])
})

test('duplicate names gain a suffix and renaming keeps them unique', () => {
  const store = createStore(memoryStorage())
  const first = store.createGroup('科技')
  const second = store.createGroup('科技')
  assert.equal(second.name, '科技 2')
  store.renameGroup(second.id, '科技')
  assert.equal(store.get().prefs.groups.find(group => group.id === second.id).name, '科技 2')
  store.renameGroup(first.id, '科创板')
  assert.equal(store.get().prefs.groups.find(group => group.id === first.id).name, '科创板')
})

test('deleting a group drops stocks that are only in that group', () => {
  const store = createStore(memoryStorage())
  const tech = store.createGroup('科技')
  store.add(item)
  store.add(hk)
  store.setActiveGroup(tech.id)
  assert.equal(store.get().prefs.activeGroup, tech.id)
  store.removeGroup(tech.id)
  const prefs = store.get().prefs
  assert.deepEqual(prefs.groups.map(group => group.id), [DEFAULT_GROUP])
  assert.deepEqual(prefs.groups[0].ids, [])
  assert.equal(prefs.rows.length, 0)
  assert.equal(prefs.activeGroup, DEFAULT_GROUP)
})

test('the default group cannot be deleted or reordered', () => {
  const store = createStore(memoryStorage())
  store.createGroup('科技')
  assert.equal(store.removeGroup(DEFAULT_GROUP), false)
  assert.equal(store.moveGroup(DEFAULT_GROUP, 1), false)
})

test('moving a stock between groups removes it from the source', () => {
  const store = createStore(memoryStorage())
  store.add(item)
  store.add(hk)
  const tech = store.createGroup('科技')
  store.add(third)
  store.setActiveGroup(DEFAULT_GROUP)
  store.moveToGroup(item.id, tech.id)
  let prefs = store.get().prefs
  assert.deepEqual(prefs.groups[0].ids, [hk.id])
  assert.deepEqual(prefs.groups.find(group => group.id === tech.id).ids, [third.id, item.id])
  store.setActiveGroup(DEFAULT_GROUP)
  assert.equal(store.moveToGroup(item.id, tech.id), false)
  store.remove(hk.id)
  prefs = store.get().prefs
  assert.deepEqual(prefs.groups.find(group => group.id === tech.id).ids, [third.id, item.id])
})

test('up and down only reorder the active group', () => {
  const store = createStore(memoryStorage())
  store.add(item)
  store.add(hk)
  store.move(hk.id, -1)
  assert.deepEqual(store.get().prefs.groups[0].ids, [hk.id, item.id])
})

test('the same stock can join several groups', () => {
  const store = createStore(memoryStorage())
  store.add(item)
  const tech = store.createGroup('科技')
  assert.equal(store.add(item), true)
  const prefs = store.get().prefs
  assert.equal(prefs.rows.length, 1)
  assert.deepEqual(prefs.groups.find(group => group.id === tech.id).ids, [item.id])
  assert.deepEqual(prefs.groups[0].ids, [item.id])
  assert.equal(store.add(item), false)
})

test('removing from one group keeps the stock in the others', () => {
  const store = createStore(memoryStorage())
  store.add(item)
  const tech = store.createGroup('科技')
  store.add(item)
  store.setActiveGroup('default')
  store.remove(item.id, 'group')
  const prefs = store.get().prefs
  assert.deepEqual(prefs.groups[0].ids, [])
  assert.deepEqual(prefs.groups.find(group => group.id === tech.id).ids, [item.id])
  assert.equal(prefs.rows.length, 1)
})

test('removing from all groups drops the row and its pin', () => {
  const store = createStore(memoryStorage())
  store.add(item)
  store.createGroup('科技')
  store.add(item)
  store.pin(item.id)
  store.remove(item.id, 'all')
  const prefs = store.get().prefs
  assert.equal(prefs.rows.length, 0)
  assert.deepEqual(prefs.groups[0].ids, [])
  assert.equal(prefs.pinned, null)
})

test('import adds symbols to the active group', () => {
  const store = createStore(memoryStorage())
  const tech = store.createGroup('科技')
  const result = store.importPrefs('SH.600519 HK.00700')
  assert.deepEqual(result, { added: 2, skipped: 0 })
  assert.deepEqual(store.get().prefs.groups.find(group => group.id === tech.id).ids, ['SH.600519', 'HK.00700'])
  assert.deepEqual(store.get().prefs.groups[0].ids, [])
})
test('saving a custom order rewrites the active group', () => {
  const store = createStore(memoryStorage())
  store.add(item)
  store.add(hk)
  store.add(third)
  assert.equal(store.setGroupOrder([third.id, item.id, hk.id]), true)
  assert.deepEqual(store.get().prefs.groups[0].ids, [third.id, item.id, hk.id])
  store.setGroupOrder(['SH.999999'])
  assert.deepEqual(store.get().prefs.groups[0].ids, [third.id, item.id, hk.id])
})
test('duplicate group names get a suffix and empty names are refused', () => {
  const store = createStore(memoryStorage())
  const first = store.createGroup('科技')
  const second = store.createGroup('科技')
  assert.equal(second.name, '科技 2')
  assert.equal(store.createGroup('   '), null)
  assert.equal(store.renameGroup(first.id, ''), false)
})

test('deleting a group keeps stocks that also live in another group', () => {
  const store = createStore(memoryStorage())
  store.add(item)
  const group = store.createGroup('科技')
  store.add(hk)
  store.setActiveGroup(DEFAULT_GROUP)
  store.add(hk)
  store.setActiveGroup(group.id)
  assert.equal(store.removeGroup(group.id), true)
  const prefs = store.get().prefs
  assert.equal(prefs.groups.length, 1)
  assert.deepEqual(prefs.groups[0].ids, [item.id, hk.id])
  assert.equal(prefs.rows.length, 2)
  assert.equal(prefs.activeGroup, 'default')
})
test('groups reorder without moving the default group', () => {
  const store = createStore(memoryStorage())
  const first = store.createGroup('A')
  const second = store.createGroup('B')
  assert.deepEqual(store.get().prefs.groups.map(group => group.name), ['', 'A', 'B'])
  assert.equal(store.moveGroup(second.id, -1), true)
  assert.deepEqual(store.get().prefs.groups.map(group => group.name), ['', 'B', 'A'])
  assert.equal(store.moveGroup(first.id, -1), true)
  assert.deepEqual(store.get().prefs.groups.map(group => group.name), ['', 'A', 'B'])
  assert.equal(store.moveGroup(first.id, -5), false)
  assert.equal(store.moveGroup('default', 1), false)
})

test('a group cannot take the default position or move past the edge', () => {
  const store = createStore(memoryStorage())
  const only = store.createGroup('科技')
  assert.equal(store.moveGroup(only.id, -1), false)
  assert.equal(store.moveGroup(only.id, 1), false)
  assert.deepEqual(store.get().prefs.groups.map(group => group.name), ['', '科技'])
})
test('removeMany drops every picked stock from all groups, pins and ticker', () => {
  const store = createStore(memoryStorage())
  store.add(item)
  store.add(hk)
  store.add(third)
  const tech = store.createGroup('科技')
  store.add(item)
  store.setActiveGroup(DEFAULT_GROUP)
  store.pin(item.id)
  store.toggleTicker(hk.id)
  assert.equal(store.removeMany([item.id, hk.id], 'all'), true)
  const prefs = store.get().prefs
  assert.deepEqual(prefs.rows.map(row => row.id), [third.id])
  assert.deepEqual(prefs.groups[0].ids, [third.id])
  assert.deepEqual(prefs.groups.find(group => group.id === tech.id).ids, [])
  assert.equal(prefs.pinned, null)
  assert.deepEqual(prefs.ticker, [])
})

test('removeMany with group scope keeps stocks that are still in another group', () => {
  const store = createStore(memoryStorage())
  store.add(item)
  const tech = store.createGroup('科技')
  store.add(item)
  store.setActiveGroup(DEFAULT_GROUP)
  assert.equal(store.removeMany([item.id], 'group'), true)
  const prefs = store.get().prefs
  assert.deepEqual(prefs.groups[0].ids, [])
  assert.deepEqual(prefs.groups.find(group => group.id === tech.id).ids, [item.id])
  assert.equal(prefs.rows.length, 1)
  assert.equal(store.removeMany([], 'all'), false)
})

test('deleting a group does not duplicate a stock that is also in the default group', () => {
  const store = createStore(memoryStorage())
  store.add(item)
  const tech = store.createGroup('科技')
  store.add(item)
  store.removeGroup(tech.id)
  const prefs = store.get().prefs
  assert.deepEqual(prefs.groups[0].ids, [item.id])
  assert.equal(prefs.rows.length, 1)
})
