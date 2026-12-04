import assert from 'node:assert/strict'
import test from 'node:test'
import { marketWindow } from '../src/host/market-clock.js'

const at = hm => Date.parse('2026-12-04T' + hm + ':00+08:00')

test('mainland sessions include their boundaries and exclude the next session', () => {
  assert.equal(marketWindow('SH', at('09:29')), 'outside')
  assert.equal(marketWindow('SH', at('09:30')), 'scheduled')
  assert.equal(marketWindow('SH', at('11:29')), 'scheduled')
  assert.equal(marketWindow('SH', at('11:30')), 'break')
  assert.equal(marketWindow('SH', at('12:59')), 'break')
  assert.equal(marketWindow('SH', at('13:00')), 'scheduled')
  assert.equal(marketWindow('SH', at('14:59')), 'scheduled')
  assert.equal(marketWindow('SH', at('15:00')), 'outside')
})

test('Hong Kong sessions shift the lunch and close windows', () => {
  assert.equal(marketWindow('HK', at('09:29')), 'outside')
  assert.equal(marketWindow('HK', at('09:30')), 'scheduled')
  assert.equal(marketWindow('HK', at('11:59')), 'scheduled')
  assert.equal(marketWindow('HK', at('12:00')), 'break')
  assert.equal(marketWindow('HK', at('12:59')), 'break')
  assert.equal(marketWindow('HK', at('13:00')), 'scheduled')
  assert.equal(marketWindow('HK', at('15:59')), 'scheduled')
  assert.equal(marketWindow('HK', at('16:00')), 'outside')
})

test('weekends are closed for both markets', () => {
  assert.equal(marketWindow('SH', Date.parse('2026-12-05T10:00:00+08:00')), 'weekend')
  assert.equal(marketWindow('HK', Date.parse('2026-12-06T10:00:00+08:00')), 'weekend')
})
