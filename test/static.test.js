/**
 * Source-level guards for mistakes that the behavioural tests cannot see:
 * a portal without a container crashes the panel at render time, and an icon
 * name missing from the table renders an invisible button. Neither fails a
 * unit test, so both are checked against the source text here.
 */
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import test from 'node:test'

const read = name => readFileSync(new URL('../src/client/' + name, import.meta.url), 'utf8')
const clientFiles = readdirSync(new URL('../src/client/', import.meta.url)).filter(name => name.endsWith('.js'))

/** Split the arguments of a call whose `(` ends at `start`, honouring strings. */
function splitArguments(source, start) {
  const args = []
  let current = ''
  let depth = 0
  let quote = null
  let escaped = false
  for (let index = start; index < source.length; index += 1) {
    const char = source[index]
    if (quote) {
      current += char
      if (escaped) escaped = false
      else if (char === '\\') escaped = true
      else if (char === quote) quote = null
      continue
    }
    if (char === '"' || char === "'" || char === '`') {
      quote = char
      current += char
      continue
    }
    if (char === '(' || char === '[' || char === '{') depth += 1
    if (char === ')' && depth === 0) {
      args.push(current)
      return args
    }
    if (char === ')' || char === ']' || char === '}') depth -= 1
    if (char === ',' && depth === 0) {
      args.push(current)
      current = ''
      continue
    }
    current += char
  }
  return args
}

test('every createPortal call passes a container', () => {
  let portals = 0
  for (const file of clientFiles) {
    const source = read(file)
    let index = source.indexOf('createPortal(')
    while (index !== -1) {
      const args = splitArguments(source, index + 'createPortal('.length)
      assert.equal(args.length, 2, file + ': createPortal call has ' + args.length + ' argument(s), expected 2')
      portals += 1
      index = source.indexOf('createPortal(', index + 1)
    }
  }
  assert.ok(portals > 0, 'the client should still render at least one portal')
})

test('every icon name used by the client exists in the icon table', () => {
  const table = read('ui.js')
  const start = table.indexOf('const icons = {')
  assert.ok(start > 0, 'icon table not found in ui.js')
  const end = table.indexOf('\n}', start)
  const defined = new Set([...table.slice(start, end).matchAll(/^\s+([a-z]+):/gm)].map(match => match[1]))

  const used = new Set()
  for (const file of clientFiles) {
    const source = read(file)
    for (const match of source.matchAll(/\bicon\('([a-z]+)'\)/g)) used.add(match[1])
    for (const match of source.matchAll(/IconButton, \{ name: '([a-z]+)'/g)) used.add(match[1])
  }

  const missing = [...used].filter(name => !defined.has(name))
  assert.deepEqual(missing, [], 'missing icons: ' + missing.join(', '))
})
test('the row ⋯ overlay never moves on hover', () => {
  const css = read('panel.css')
  const visibility = css.match(/\.sw-row:hover \.sw-row-actions[^}]*\}/)?.[0] ?? ''
  assert.match(visibility, /opacity: 1/)
  assert.doesNotMatch(visibility, /padding-left|padding-inline-start/)
  // one copy each: blind string replaces once duplicated these blocks
  assert.equal((css.match(/^\.sw-drag-handle \{/m) ?? []).length, 1)
  assert.equal((css.match(/^\.sw-row-actions \{/m) ?? []).length, 1)
  assert.equal((css.match(/^\.sw-foot-actions \{/m) ?? []).length, 1)
  assert.equal((css.match(/padding-left: 22px/g) ?? []).length, 1)
})