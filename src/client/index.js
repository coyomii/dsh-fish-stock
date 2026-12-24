import React from 'react'
import { remote } from './remote-client.js'
import { marketWindow } from '../host/market-clock.js'
import { createPanel } from './panel.js'
import { icon } from './ui.js'
import { matchesShortcut } from '../shared/shortcut.js'
import { createStore, PREFS } from './state.js'
import { installStrings, t } from './strings.js'
import { createTicker } from './ticker.js'
import { quoteSymbols } from './ticker-layout.js'

export const inject = ['slots', 'sidebarRightTabs', 'sidebarRight', 'layout', 'remote']

const h = React.createElement
const KIND = 'stock-watch'
const TAB = 'dsh-fish-stock'

function useStorage() {
  const storage = globalThis.localStorage
  return { getItem: key => storage.getItem(key), setItem: (key, value) => storage.setItem(key, value) }
}

export function apply(ctx) {
  const store = createStore(useStorage())
  ctx.effect(() => installStrings(ctx), 'stock-watch: locale')
  let mounted
  let namespace
  let timer
  let pending
  let panels = 0
  let tickers = 0
  let disposed = false
  const lifetime = new AbortController()
  const currentIds = () => quoteSymbols(store.get().prefs, panels > 0, tickers > 0)

  ctx.effect(() => {
    mounted = ctx.remote.$mount(remote)
    ctx.inject(['remote.stockWatch'], scope => { namespace = scope.remote.stockWatch })
    // Keep the rejection observable through the interface even if no panel opens.
    mounted.catch(error => console.error('[stock-watch] remote registration failed', error))
    return async () => {
      disposed = true
      clearTimeout(timer)
      lifetime.abort()
      const dispose = await mounted.catch(() => null)
      if (typeof dispose === 'function') await dispose()
    }
  }, 'stock-watch: host channel')

  async function api(method, arg, signal) {
    await mounted
    const combined = signal ? AbortSignal.any([signal, lifetime.signal]) : lifetime.signal
    const target = namespace ?? ctx.get('remote.stockWatch')
    if (!target) throw new Error('Missing stockWatch Remote service')
    const result = await target[method](arg, combined)
    if (!result.ok) throw result.error
    return result.value
  }

  function schedule() {
    clearTimeout(timer)
    const { prefs } = store.get()
    const ids = currentIds()
    if (disposed || document.hidden || !ids.length) return
    const now = Date.now()
    const marketOpen = ids.some(id => {
      const window = marketWindow(id.slice(0, 2), now)
      return window === 'scheduled' || window === 'auction'
    })
    timer = setTimeout(() => void run(), marketOpen ? prefs.settings.interval * 1000 : 120_000)
  }

  function run() {
    if (disposed || document.hidden) return Promise.resolve()
    if (pending) return pending
    const ids = currentIds()
    if (!ids.length) return Promise.resolve()
    clearTimeout(timer)
    store.setLoading(true)
    pending = api('quotes', ids).then(result => {
      if (!disposed) {
        store.noteRefresh(true)
        store.accept(result)
      }
    }).catch(error => {
      // Keep the code visible: a collapsed "temporarily unavailable" hides every
      // real cause (missing endpoint, denied access, bad arguments).
      const code = typeof error?.code === 'string' && error.code ? error.code : 'unavailable'
      console.warn('[stock-watch] quote channel failed:', code, error?.message)
      if (!disposed) {
        store.noteRefresh(false)
        store.failed({ code, message: error?.message })
      }
    }).finally(() => {
      pending = null
      if (currentIds().some(id => !ids.includes(id))) void run()
      else schedule()
    })
    return pending
  }

  function watchPanel() {
    panels += 1
    if (panels === 1) store.noteOpen()
    void run()
    return () => { panels -= 1; schedule() }
  }

  function watchTicker() {
    tickers += 1
    void run()
    return () => { tickers -= 1; schedule() }
  }

  /** One entry point for the footer button and the keyboard shortcut. */
  function togglePanel() {
    const right = ctx.sidebarRight
    try {
      if (typeof right.isExpanded === 'function' && right.isExpanded()) right.toggleExpanded()
      else right.openTab(KIND)
      return true
    } catch (error) {
      console.info('[stock-watch] right sidebar unavailable', error?.message)
      return false
    }
  }

  ctx.effect(() => {
    const onVisibility = () => {
      if (document.hidden) clearTimeout(timer)
      else void run()
    }
    const onStorage = event => { if (event.key === PREFS) store.resync() }
    let prefs = store.get().prefs
    const unsubscribe = store.subscribe(() => {
      const next = store.get().prefs
      if (prefs === next) return
      const previousIds = quoteSymbols(prefs, panels > 0, tickers > 0)
      const added = quoteSymbols(next, panels > 0, tickers > 0).some(id => !previousIds.includes(id))
      prefs = next
      if (added) queueMicrotask(() => void run())
      else schedule()
    })
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener('storage', onStorage)
      document.removeEventListener('visibilitychange', onVisibility)
      unsubscribe()
    }
  }, 'stock-watch: visibility')

  const Panel = createPanel({ store, api, refresh: run, watchPanel })
  const Ticker = createTicker({
    store, session: ctx.sidebarRight.mounted, watchTicker,
    openStock: id => ctx.sidebarRight.openTab(KIND, { params: { symbol: id } }),
  })
  function FooterAction({ wide }) {
    const [openError, setOpenError] = React.useState(false)
    const shortcut = React.useSyncExternalStore(store.subscribe, () => store.get().prefs.settings.shortcut)
    const label = shortcut ? t('tab.title') + ' (' + shortcut + ')' : t('tab.title')
    const wideMode = wide !== false
    return h(React.Fragment, null,
      h('style', null, '.sw-footer-entry{position:relative;display:inline-flex;align-items:center;justify-content:center;flex:none;width:42px;height:42px;margin:4px 2px;padding:0;border:0;border-radius:12px;background:transparent;color:var(--dsw-alias-label-secondary,inherit);cursor:pointer}.sw-footer-entry.sw-footer-rail{width:36px;height:36px}.sw-footer-entry:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(106,117,128,.14));color:var(--dsw-alias-label-primary,inherit)}.sw-footer-entry:focus-visible{outline:1px solid var(--dsw-alias-brand-primary,#2457c6);outline-offset:1px}.sw-footer-entry svg{display:block;width:18px;height:18px}.sw-footer-entry.sw-footer-wide svg{width:16px;height:16px}.sw-footer-tip{position:absolute;bottom:68px;left:14px;padding:6px 8px;border-radius:7px;background:var(--dsw-alias-bg-layer-1,#f4f6f8);font-size:11px;z-index:5}'),
      h('button', {
        type: 'button', className: 'sw-footer-entry ' + (wideMode ? 'sw-footer-wide' : 'sw-footer-rail'),
        title: label, 'aria-label': label, 'data-stock-watch-entry': '',
        'aria-pressed': panels > 0,
        onClick: () => setOpenError(!togglePanel()),
        onBlur: () => setOpenError(false),
      }, icon('chart')),
      openError && h('span', { className: 'sw-footer-tip', role: 'status' }, t('footer.tip')))
  }

  ctx.effect(() => ctx.sidebarRightTabs.register({
    id: TAB, kind: KIND, title: () => t('tab.title'),
    guide: [{ id: KIND, order: 80, title: () => t('tab.title'), description: () => t('guide.description'), icon: () => icon('chart') }],
  }), 'stock-watch: native tab')
  ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () =>
    ctx.slots.register({ name: 'sidebar.right.pane.tab', key: TAB }, Panel)), 'stock-watch: tab body')
  ctx.effect(() => ctx.slots.inject('shell.overlay', () =>
    ctx.slots.register({ name: 'shell.overlay', id: KIND }, Ticker)), 'stock-watch: conversation ticker')
  ctx.effect(() => ctx.slots.inject('sidebar.footer.action', () =>
    ctx.slots.register({ name: 'sidebar.footer.action', id: KIND, order: 5 }, FooterAction)), 'stock-watch: footer entry')

  ctx.effect(() => {
    const onKey = event => {
      const { settings } = store.get().prefs
      if (event.repeat) return
      const target = event.target
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName || ''))) return
      if (settings.shortcut && matchesShortcut(event, settings.shortcut)) {
        event.preventDefault()
        togglePanel()
      } else if (settings.tickerShortcut && matchesShortcut(event, settings.tickerShortcut)) {
        event.preventDefault()
        store.configure({ showTicker: !settings.showTicker })
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, 'stock-watch: shortcut')
}
