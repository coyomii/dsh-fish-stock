/**
 * Keyboard-combo helpers for the panel shortcut. A combo always carries at
 * least one of Ctrl/Alt/Meta so a bare letter can never fire while typing.
 */
const MODIFIER_KEYS = new Set(['Control', 'Alt', 'Shift', 'Meta', 'CapsLock'])
const ORDER = ['Ctrl', 'Alt', 'Shift', 'Meta']
const NAMED = {
  ' ': 'Space',
  Escape: 'Esc',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
}

export function normalizeKey(key) {
  if (typeof key !== 'string' || !key || MODIFIER_KEYS.has(key)) return null
  if (NAMED[key]) return NAMED[key]
  if (key.length === 1) return /[a-z]/i.test(key) ? key.toUpperCase() : key
  return /^F\d{1,2}$/.test(key) ? key : null
}

/** `Alt+Shift+S` for a keydown, or null when the event cannot form a combo. */
export function eventCombo(event) {
  const key = normalizeKey(event?.key)
  if (!key) return null
  const modifiers = ORDER.filter(name => event[name.toLowerCase() + 'Key'])
  if (!modifiers.some(name => name !== 'Shift')) return null
  return [...modifiers, key].join('+')
}

/** Normalize a stored combo, or null when it is unusable. */
export function parseCombo(value) {
  if (typeof value !== 'string') return null
  const parts = value.split('+').map(part => part.trim()).filter(Boolean)
  if (parts.length < 2) return null
  const key = normalizeKey(parts[parts.length - 1])
  const canonical = name => ORDER.find(item => item.toLowerCase() === name.toLowerCase())
  const modifiers = parts.slice(0, -1).map(canonical)
  if (!key || modifiers.some(part => !part)) return null
  if (!modifiers.some(part => part !== 'Shift')) return null
  const ordered = ORDER.filter(name => modifiers.includes(name))
  return [...ordered, key].join('+')
}

export function matchesShortcut(event, combo) {
  const parsed = parseCombo(combo)
  return !!parsed && eventCombo(event) === parsed
}
