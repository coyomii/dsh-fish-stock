import assert from 'node:assert/strict'
import test from 'node:test'
import { manualSortAction, moveItem, sortRows } from '../src/client/sort.js'

const rows = [
  { id: 'SH.600519', name: '贵州茅台' },
  { id: 'SZ.300750', name: '宁德时代' },
  { id: 'SZ.000001', name: '平安银行' },
  { id: 'SH.601318', name: '中国平安' },
]

test('name sorting follows 拼音 order and reverses on demand', () => {
  const asc = sortRows(rows, { sort: 'name' }).map(row => row.name)
  assert.deepEqual(asc, ['贵州茅台', '宁德时代', '平安银行', '中国平安'])
  const desc = sortRows(rows, { sort: 'nameDesc' }).map(row => row.name)
  assert.deepEqual(desc, [...asc].reverse())
})

test('manual order is untouched and pinned floats first', () => {
  assert.deepEqual(sortRows(rows, { sort: 'manual' }).map(row => row.id), rows.map(row => row.id))
  const pinned = sortRows(rows, { sort: 'name', pinned: 'SH.601318' }).map(row => row.id)
  assert.equal(pinned[0], 'SH.601318')
  assert.deepEqual(sortRows(rows, { sort: 'rise', pinned: 'SH.601318' })[0].id, 'SH.601318')
})

test('change sorting puts gainers first and unquoted rows last', () => {
  const cached = {
    'SH.600519': { changePct: 1.2 },
    'SZ.300750': { changePct: -3.4 },
    'SZ.000001': { changePct: 0 },
  }
  assert.deepEqual(
    sortRows(rows, { sort: 'rise', cached }).map(row => row.id),
    ['SH.600519', 'SZ.000001', 'SZ.300750', 'SH.601318'],
  )
  assert.deepEqual(
    sortRows(rows, { sort: 'fall', cached }).map(row => row.id),
    ['SZ.300750', 'SZ.000001', 'SH.600519', 'SH.601318'],
  )
})
test('added sorting uses addedAt and falls back to list order', () => {
  const stamped = [
    { id: 'A', name: '甲', addedAt: 2000 },
    { id: 'B', name: '乙', addedAt: 1000 },
    { id: 'D', name: '丁', addedAt: 3000 },
  ]
  assert.deepEqual(sortRows(stamped, { sort: 'added' }).map(row => row.id), ['D', 'A', 'B'])
  assert.deepEqual(sortRows(stamped, { sort: 'addedAsc' }).map(row => row.id), ['B', 'A', 'D'])

  const legacy = [{ id: 'X', name: '甲' }, { id: 'Y', name: '乙' }, { id: 'Z', name: '丙' }]
  assert.deepEqual(sortRows(legacy, { sort: 'added' }).map(row => row.id), ['Z', 'Y', 'X'])
  assert.deepEqual(sortRows(legacy, { sort: 'addedAsc' }).map(row => row.id), ['X', 'Y', 'Z'])
})
test('moveItem reorders without mutating the source', () => {
  const list = ['a', 'b', 'c', 'd']
  assert.deepEqual(moveItem(list, 0, 2), ['b', 'c', 'a', 'd'])
  assert.deepEqual(moveItem(list, 3, 1), ['a', 'd', 'b', 'c'])
  assert.deepEqual(moveItem(list, 1, 1), list)
  assert.deepEqual(moveItem(list, -1, 2), list)
  assert.deepEqual(list, ['a', 'b', 'c', 'd'])
})
test('clicking 自定义排序 follows the state machine', () => {
  assert.equal(manualSortAction('rise', false), 'apply')
  assert.equal(manualSortAction('name', false), 'apply')
  assert.equal(manualSortAction('manual', false), 'edit')
  assert.equal(manualSortAction('manual', true), 'cancel')
  assert.equal(manualSortAction('rise', true), 'cancel')
})