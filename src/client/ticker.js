import React from 'react'
import { createPortal } from 'react-dom'
import { direction, displayPct } from '../shared/model.js'
import { fullTime, useFlash } from './panel.js'
import { strings, t } from './strings.js'
import { quoteStatus, sameSession, statusKind, statusText } from './view.js'
import { chipWidth, MORE_WIDTH, GAP, visibleTickerCount } from './ticker-layout.js'
import stylesheet from './ticker.css'

const h = React.createElement
const LEADING = '[data-conversation-header-leading]'
const TICKER = '[data-stock-watch-ticker]'

function locateTicker(header) {
  const tabRow = header?.querySelector('[data-conversation-tabs]')?.parentElement
  if (tabRow) {
    const rect = tabRow.getBoundingClientRect()
    const controls = [...tabRow.children].filter(child => !child.matches(TICKER))
    const edge = Math.max(rect.left, ...controls
      .map(child => child.getBoundingClientRect()).filter(box => box.top < rect.top + 25).map(box => box.right))
    const width = Math.floor(rect.right - edge - 14)
    if (width >= MORE_WIDTH) return { target: tabRow, width, inline: false }
  }
  // A new conversation has no view tabs. Use the available title row there.
  const title = header?.querySelector('[data-conversation-header-corner]')?.parentElement
  return title ? { target: title, width: Math.min(232, Math.floor(title.clientWidth * .55)), inline: true } : null
}

function useTickerLayout(sessionId, enabled) {
  const [layout, setLayout] = React.useState(null)
  React.useLayoutEffect(() => {
    if (!sessionId || !enabled) {
      setLayout(null)
      return
    }
    let header
    let frame
    let measuredAt = 0
    const observed = new Set()
    const resize = new ResizeObserver(() => measure(true))
    function measure(force) {
      // Chat streaming mutates the DOM continuously; a measurement is a document
      // query plus layout reads, so resize and header identity changes stay
      // immediate while generic mutations are throttled.
      const started = performance.now()
      if (!force && started - measuredAt < 200) return
      measuredAt = started
      const leading = Array.from(document.querySelectorAll(LEADING)).find(node => node.closest('header')?.getClientRects().length)
      header = leading?.closest('header')
      const next = locateTicker(header)
      const targets = new Set([header, next?.target, ...Array.from(next?.target.children ?? []).filter(child => !child.matches(TICKER))].filter(Boolean))
      for (const node of observed) if (!targets.has(node)) { resize.unobserve(node); observed.delete(node) }
      for (const node of targets) if (!observed.has(node)) { resize.observe(node); observed.add(node) }
      setLayout(old => old?.target === next?.target && old?.width === next?.width && old?.inline === next?.inline ? old : next)
    }
    function queue() {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => measure(false))
    }
    const changes = new MutationObserver(records => {
      if (!header?.isConnected || records.some(({ target }) =>
        header.contains(target) && !target.closest?.(TICKER))) queue()
    })
    changes.observe(document.body, { childList: true, subtree: true })
    measure(true)
    return () => { changes.disconnect(); resize.disconnect(); cancelAnimationFrame(frame) }
  }, [sessionId, enabled])
  return layout
}

const label = (row, quote) => quote?.name || row.name || row.id

/**
 * One pinned quote. The leading slot doubles as the status indicator and the
 * unpin control: the dot turns into a `×` on hover or keyboard focus, so the
 * name keeps its room without a separate text badge.
 */
const TickerChip = React.memo(function TickerChip(
  { row, quote, live, interval, width, fluid, openStock, onContextMenu, onUnpin, registerChip, onOverflow, localeVersion },
) {
  const flash = useFlash(quote?.last)
  const name = label(row, quote)
  const currentSession = quote ? sameSession(quote.quoteAt, Date.now()) : false
  const pct = currentSession ? displayPct(quote?.changePct) : '—'
  const status = quoteStatus(row, quote, live, Date.now(), interval)
  const side = direction(currentSession ? quote?.changePct : null)
  const nameRef = React.useRef(null)
  const previousSession = quote && !currentSession && quote.changePct != null
    ? t('row.previousSession', { pct: displayPct(quote.changePct) })
    : null
  const summary = [name, pct, status && statusText(status), previousSession,
    quote?.quoteAt != null ? t('ticker.quoteTime', { time: fullTime(quote.quoteAt) }) : null]
    .filter(Boolean).join('，')
  // Self-correction: if the measured width still clips the name (font metrics
  // differ from the canvas estimate), ask for exactly the missing pixels.
  React.useLayoutEffect(() => {
    const node = nameRef.current
    if (fluid || !node) return
    const missing = node.scrollWidth - node.clientWidth
    if (missing > 0) onOverflow(row.id, missing + 2)
  }, [fluid, row.id, quote, width, localeVersion, onOverflow])
  return h('div', {
    className: 'sw-ticker-chip', 'data-flash': flash || undefined, 'data-side': side,
    style: fluid ? undefined : { width: width + 'px' },
  },
  h('button', {
    type: 'button', className: 'sw-ticker-flag', 'data-kind': status ? statusKind(status) : 'none',
    title: status ? statusText(status) + ' · ' + t('menu.unpin') : t('menu.unpin'),
    'aria-label': (status ? statusText(status) + '，' : '') + t('menu.unpin') + ' ' + name,
    onClick: event => { event.stopPropagation(); onUnpin(row.id) },
    onContextMenu: event => onContextMenu(row, event),
  },
  h('span', { className: 'sw-ticker-dot', 'aria-hidden': true }),
  h('span', { className: 'sw-ticker-x', 'aria-hidden': true }, '×')),
  h('button', {
    type: 'button', className: 'sw-ticker-open', 'data-ticker-symbol': row.id,
    title: summary, 'aria-label': summary,
    ref: node => registerChip(row.id, node),
    onClick: () => openStock(row.id),
    onContextMenu: event => onContextMenu(row, event),
  },
  h('span', { className: 'sw-ticker-name', ref: nameRef }, name),
  h('span', { className: 'sw-ticker-pct', 'data-side': side }, pct)))
}, (previous, next) => previous.quote === next.quote
  && previous.live === next.live
  && previous.interval === next.interval
  && previous.width === next.width
  && previous.fluid === next.fluid
  && previous.row === next.row
  && previous.localeVersion === next.localeVersion
  && previous.onOverflow === next.onOverflow
  && previous.openStock === next.openStock)

function TickerMenu({ anchor, name, onClose, onOpen, onUnpin, onRemove }) {
  const root = React.useRef(null)
  const [position, setPosition] = React.useState({ left: anchor.x, top: anchor.y })

  React.useLayoutEffect(() => {
    const node = root.current
    if (!node) return
    const box = node.getBoundingClientRect()
    setPosition({
      left: Math.max(6, Math.min(anchor.x, window.innerWidth - box.width - 6)),
      top: Math.max(6, Math.min(anchor.y, window.innerHeight - box.height - 6)),
    })
    node.querySelector('[role="menuitem"]')?.focus({ preventScroll: true })
  }, [anchor.x, anchor.y])

  React.useEffect(() => {
    const outside = event => { if (!root.current?.contains(event.target)) onClose(false) }
    const keys = event => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onClose(true)
        return
      }
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
      event.preventDefault()
      const items = [...root.current.querySelectorAll('[role="menuitem"]')]
      const index = items.indexOf(document.activeElement)
      items[(index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus({ preventScroll: true })
    }
    const dismiss = () => onClose(false)
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('keydown', keys, true)
    window.addEventListener('resize', dismiss)
    window.addEventListener('scroll', dismiss, true)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('keydown', keys, true)
      window.removeEventListener('resize', dismiss)
      window.removeEventListener('scroll', dismiss, true)
    }
  }, [onClose])

  const item = (text, action, danger) => h('button', {
    type: 'button', role: 'menuitem', className: 'sw-ticker-menu-item', 'data-danger': danger || undefined,
    onClick: action,
  }, text)

  return h('div', {
    className: 'sw-ticker-menu', role: 'menu', ref: root, 'aria-label': t('menu.label', { name }),
    style: { left: position.left + 'px', top: position.top + 'px' },
  },
  item(t('menu.open'), onOpen),
  item(t('menu.unpin'), onUnpin),
  h('div', { className: 'sw-ticker-menu-sep', role: 'separator' }),
  item(t('menu.remove'), onRemove, true))
}

function TickerStrip({ layout, state, rows, openStock, store, localeVersion }) {
  const [expanded, setExpanded] = React.useState(false)
  const [menu, setMenu] = React.useState(null)
  const [extra, setExtra] = React.useState({})
  const menuSymbol = React.useRef(null)
  const chips = React.useRef(new Map())
  const root = React.useRef(null)
  const trigger = React.useRef(null)
  const { cached, live, prefs, issues } = state
  const fontFamily = React.useMemo(() => {
    try { return getComputedStyle(document.body).fontFamily || undefined } catch { return undefined }
  }, [])
  const widths = rows.map(row => chipWidth(label(row, cached[row.id]), displayPct(cached[row.id]?.changePct), fontFamily) + (extra[row.id] ?? 0))
  const widthById = new Map(rows.map((row, index) => [row.id, widths[index]]))
  const count = visibleTickerCount(widths, layout.width)
  const visible = rows.slice(0, count)
  const overflow = rows.slice(count)
  const menuId = React.useId()
  const hostDown = issues.some(issue => issue.provider === 'host')

  React.useEffect(() => {
    if (!expanded) return
    const outside = event => { if (!root.current?.contains(event.target)) setExpanded(false) }
    const escape = event => {
      if (event.key !== 'Escape') return
      if (root.current?.contains(document.activeElement)) {
        event.stopPropagation()
        trigger.current?.focus()
      }
      setExpanded(false)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape, true)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape, true)
    }
  }, [expanded])
  React.useEffect(() => { if (!overflow.length) setExpanded(false) }, [overflow.length])

  function openMenu(row, event) {
    event.preventDefault()
    event.stopPropagation()
    setExpanded(false)
    menuSymbol.current = row.id
    setMenu({ id: row.id, x: event.clientX, y: event.clientY })
  }

  const closeMenu = React.useCallback(restoreFocus => {
    const id = menuSymbol.current
    setMenu(null)
    if (restoreFocus && id) chips.current.get(id)?.focus({ preventScroll: true })
  }, [])

  const registerChip = React.useCallback((id, node) => {
    if (node) chips.current.set(id, node)
    else chips.current.delete(id)
  }, [])

  const grow = React.useCallback((id, px) => {
    setExtra(previous => {
      const current = previous[id] ?? 0
      if (current >= 80) return previous
      return { ...previous, [id]: Math.min(80, current + px) }
    })
  }, [])

  const chip = (row, fluid) => h(TickerChip, {
    key: row.id,
    row,
    quote: cached[row.id],
    live: hostDown ? 'provider-error' : live[row.id],
    interval: prefs.settings.interval,
    width: widthById.get(row.id) ?? 110,
    fluid: Boolean(fluid),
    openStock: id => { setExpanded(false); openStock(id) },
    onContextMenu: openMenu,
    onUnpin: id => store.toggleTicker(id),
    registerChip,
    onOverflow: grow,
    localeVersion,
  })

  const hiddenNames = overflow.map(row => label(row, cached[row.id])).join('、')

  return h('div', {
    className: 'sw-ticker', 'data-stock-watch-ticker': '', 'data-inline': layout.inline || undefined,
    'data-up-color': prefs.settings.upColor, role: 'group', 'aria-label': t('ticker.group'), ref: root,
    style: { '--sw-more-width': MORE_WIDTH + 'px', '--sw-chip-gap': GAP + 'px' },
    onContextMenu: event => event.preventDefault(),
  }, h('style', null, stylesheet), visible.map(row => chip(row, false)),
  overflow.length > 0 && h('button', {
    type: 'button', className: 'sw-ticker-more', ref: trigger, 'aria-controls': expanded ? menuId : undefined,
    'aria-expanded': expanded, 'aria-label': t('ticker.more', { count: overflow.length }), title: hiddenNames,
    onClick: () => setExpanded(!expanded),
  }, '+' + overflow.length),
  expanded && overflow.length > 0 && h('div', { className: 'sw-ticker-popup', id: menuId },
    overflow.map(row => chip(row, true))),
  menu && createPortal(h(TickerMenu, {
    anchor: menu,
    name: label(rows.find(row => row.id === menu.id) ?? { id: menu.id }, cached[menu.id]),
    onClose: closeMenu,
    onOpen: () => { const id = menu.id; setMenu(null); openStock(id) },
    onUnpin: () => { store.toggleTicker(menu.id); setMenu(null) },
    onRemove: () => { store.remove(menu.id); setMenu(null) },
  }), document.body))
}

export function createTicker({ store, openStock, session, watchTicker }) {
  return function Ticker() {
    const state = React.useSyncExternalStore(store.subscribe, store.get)
    const sessionId = React.useSyncExternalStore(session.subscribe, session.getSnapshot)
    const localeVersion = React.useSyncExternalStore(strings.subscribe, strings.version)
    const enabled = state.prefs.ticker.length > 0
    const layout = useTickerLayout(sessionId, enabled)
    const watching = Boolean(sessionId && layout && enabled)
    React.useEffect(() => {
      if (watching) return watchTicker()
    }, [watching])
    if (!watching) return null
    const byId = new Map(state.prefs.rows.map(row => [row.id, row]))
    const rows = state.prefs.ticker.map(id => byId.get(id)).filter(Boolean)
    return createPortal(h(TickerStrip, { layout, state, rows, openStock, store, localeVersion }), layout.target)
  }
}
