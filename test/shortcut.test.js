import assert from 'node:assert/strict'
import test from 'node:test'
import { DEFAULT_SETTINGS, settings } from '../src/shared/model.js'
import { eventCombo, matchesShortcut, normalizeKey, parseCombo } from '../src/shared/shortcut.js'

const key = (value, extra = {}) => ({ key: value, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, ...extra })

test('a combo always includes at least one non-shift modifier', () => {
  assert.equal(eventCombo(key('s', { altKey: true, shiftKey: true })), 'Alt+Shift+S')
  assert.equal(eventCombo(key('s')), null)
  assert.equal(eventCombo(key('S', { shiftKey: true })), null)
  assert.equal(eventCombo(key('Control', { ctrlKey: true })), null)
  assert.equal(eventCombo(key('F5', { ctrlKey: true })), 'Ctrl+F5')
  assert.equal(eventCombo(key(' ', { ctrlKey: true })), 'Ctrl+Space')
})

test('parseCombo normalizes order and rejects unusable values', () => {
  assert.equal(parseCombo('shift+alt+s'), 'Alt+Shift+S')
  assert.equal(parseCombo('meta+ctrl+k'), 'Ctrl+Meta+K')
  assert.equal(parseCombo('Shift+S'), null)
  assert.equal(parseCombo('Alt'), null)
  assert.equal(parseCombo(null), null)
  assert.equal(parseCombo(42), null)
})

test('normalizeKey maps named keys and drops bare modifiers', () => {
  assert.equal(normalizeKey('a'), 'A')
  assert.equal(normalizeKey('Escape'), 'Esc')
  assert.equal(normalizeKey('ArrowUp'), 'Up')
  assert.equal(normalizeKey('F12'), 'F12')
  assert.equal(normalizeKey('Shift'), null)
})

test('matchesShortcut compares the normalized combo', () => {
  assert.equal(matchesShortcut(key('s', { altKey: true, shiftKey: true }), 'Shift+Alt+S'), true)
  assert.equal(matchesShortcut(key('s', { altKey: true }), 'Alt+Shift+S'), false)
})

test('settings keeps a custom shortcut and falls back to the default', () => {
  assert.equal(settings({ interval: 10, upColor: 'red' }).shortcut, DEFAULT_SETTINGS.shortcut)
  assert.equal(settings({ interval: 10, upColor: 'red', shortcut: null }).shortcut, null)
  assert.equal(settings({ interval: 10, upColor: 'red', shortcut: 'ctrl+shift+s' }).shortcut, 'Ctrl+Shift+S')
  assert.equal(settings({ interval: 10, upColor: 'red', shortcut: 'nonsense' }).shortcut, null)
})

test('settings carries the composer shortcut and its visibility', () => {
  assert.equal(settings({}).tickerShortcut, DEFAULT_SETTINGS.tickerShortcut)
  assert.equal(settings({ interval: 10, upColor: 'red', tickerShortcut: 'alt+shift+t' }).tickerShortcut, 'Alt+Shift+T')
  assert.equal(settings({ interval: 10, upColor: 'red', tickerShortcut: null }).tickerShortcut, null)
  assert.equal(settings({ interval: 10, upColor: 'red' }).showTicker, true)
  assert.equal(settings({ interval: 10, upColor: 'red', showTicker: false }).showTicker, false)
})
