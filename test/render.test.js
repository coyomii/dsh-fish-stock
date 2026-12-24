/**
 * Render smoke test: the panel is rendered once with stub React hooks, so a
 * reference error in the render path (the class of bug that blanks the panel
 * at runtime) fails `npm test` instead of the UI. Effects are not executed, so
 * this covers structure and lookups, not interactions.
 */
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const project = fileURLToPath(new URL('..', import.meta.url))

const REACT_STUB = `
const React = {
  Fragment: Symbol('Fragment'),
  createElement(type, props, ...children) { return { type, props: props ?? {}, children } },
  useState(value) { return [typeof value === 'function' ? value() : value, () => {}] },
  useEffect() {},
  useLayoutEffect() {},
  useRef(value) { return { current: value } },
  useCallback(fn) { return fn },
  useMemo(fn) { return fn() },
  useId() { return 'id' },
  memo(component) { return component },
  useSyncExternalStore(subscribe, get) { return get() },
}
export const { Fragment, createElement, useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo, useId, memo, useSyncExternalStore } = React
export default React
`

const PORTAL_STUB = `
export function createPortal(children, container) { return { type: 'portal', children, container } }
export default { createPortal }
`

function harness() {
  const panel = join(project, 'src/client/panel.js')
  const state = join(project, 'src/client/state.js')
  return `
import { createPanel } from ${JSON.stringify(panel)}
import { createStore } from ${JSON.stringify(state)}

const values = new Map()
const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) }
const store = createStore(storage)
store.add({ id: 'SH.600519', name: '贵州茅台' })
store.add({ id: 'HK.00700', name: '腾讯控股' })

const render = () => {
  const Panel = createPanel({ store, api: async () => ({ matches: [] }), refresh: async () => {}, watchPanel: () => {} })
  const useTabInfo = () => ({ tab: { visible: true, navigation: { revision: 0, params: {} } } })
  let count = 0
  const walk = node => {
    if (Array.isArray(node)) { node.forEach(walk); return }
    if (!node || typeof node !== 'object') return
    if (node.type) count += 1
    const props = node.props ?? {}
    for (const value of Object.values(props)) if (Array.isArray(value)) walk(value)
    if (node.children) walk(node.children)
  }
  walk(Panel({ useTabInfo }))
  return count
}

export const oneGroup = render()
store.createGroup('科技')
export const twoGroups = render()
store.removeGroup(store.get().prefs.groups[1].id)
`
}

test('the panel renders in one-group and multi-group states', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sw-render-'))
  try {
    writeFileSync(join(dir, 'react.js'), REACT_STUB)
    writeFileSync(join(dir, 'react-dom.js'), PORTAL_STUB)
    const entry = join(dir, 'entry.js')
    writeFileSync(entry, harness())
    const bundled = await build({
      entryPoints: [entry],
      bundle: true,
      platform: 'node',
      format: 'esm',
      outfile: join(dir, 'out.mjs'),
      write: false,
      loader: { '.css': 'text' },
      alias: {
        react: join(dir, 'react.js'),
        'react-dom': join(dir, 'react-dom.js'),
      },
      logLevel: 'silent',
    })
    const code = bundled.outputFiles[0].text
    const module = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
    assert.ok(module.oneGroup > 10, 'one-group render produced too few elements: ' + module.oneGroup)
    assert.ok(module.twoGroups >= module.oneGroup, 'two-group render shrank: ' + module.twoGroups)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

function splitHarness() {
  const client = name => join(project, 'src/client/', name)
  return `
import { SettingsView } from ${JSON.stringify(client('settings.js'))}
import { Detail } from ${JSON.stringify(client('detail.js'))}
import { Menu, SortMenu } from ${JSON.stringify(client('menus.js'))}
import { ConfirmBar } from ${JSON.stringify(client('confirm-bar.js'))}
import { createStore } from ${JSON.stringify(join(project, 'src/client/state.js'))}

// Menu/SortMenu pass document.body to the portal stub; the effects that use
// document listeners never run because the React stub's effects are no-ops.
globalThis.document = { body: {} }

const values = new Map()
const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) }
const store = createStore(storage)
store.add({ id: 'SH.600519', name: '贵州茅台' })
const state = store.get()

const render = node => {
  let count = 0
  const walk = value => {
    if (Array.isArray(value)) { value.forEach(walk); return }
    if (!value || typeof value !== 'object') return
    if (value.type) count += 1
    for (const prop of Object.values(value.props ?? {})) if (Array.isArray(prop)) walk(prop)
    if (value.children) walk(value.children)
  }
  walk(node)
  return count
}

export const settings = render(SettingsView({
  prefs: state.prefs, cached: state.cached, stats: state.stats, store,
  onDone() {}, onConfirmGroup() {},
}))
export const detail = render(Detail({
  row: { id: 'SH.600519', market: 'SH', code: '600519', name: '贵州茅台' }, quote: undefined,
  pinned: false, position: 0, length: 1, tickerIndex: -1, tickerLength: 0, groupCount: 1, memberships: 1,
  onTicker: false, store, onClose() {}, onRequestRemove() {}, onMoveTo() {}, localeVersion: 0, closing: false,
}))
export const menu = render(Menu({ x: 10, y: 10, anchor: null, items: [{ key: 'a', label: '测试', onSelect() {} }], onClose() {} }))
export const sortMenu = render(SortMenu({ x: 10, y: 10, anchor: null, sort: 'manual', editing: false, canEdit: true, onSelect() {}, onSave() {}, onClose() {} }))
export const confirm = render(ConfirmBar({ view: { text: '删除？', run() {} }, onCancel() {} }))
`
}

test('split detail, settings and menu components still render', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sw-split-'))
  try {
    writeFileSync(join(dir, 'react.js'), REACT_STUB)
    writeFileSync(join(dir, 'react-dom.js'), PORTAL_STUB)
    const entry = join(dir, 'entry.js')
    writeFileSync(entry, splitHarness())
    const bundled = await build({
      entryPoints: [entry], bundle: true, platform: 'node', format: 'esm', write: false,
      loader: { '.css': 'text' },
      alias: { react: join(dir, 'react.js'), 'react-dom': join(dir, 'react-dom.js') },
      logLevel: 'silent',
    })
    const module = await import('data:text/javascript;base64,' + Buffer.from(bundled.outputFiles[0].text).toString('base64'))
    for (const name of ['settings', 'detail', 'menu', 'sortMenu', 'confirm']) {
      assert.ok(module[name] > 0, name + ' render produced no elements')
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})