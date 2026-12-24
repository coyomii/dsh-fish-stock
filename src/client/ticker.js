import React from 'react'
import { createPortal } from 'react-dom'
import { direction, displayPct } from '../shared/model.js'
import { fullTime } from './format.js'
import { useFlash } from './ui.js'
import { strings, t } from './strings.js'
import { quoteStatus, sameSession, statusKind, statusText } from './view.js'
import { chipWidth, gridLayout, gridPlacement, rowsFor, CHIP_HEIGHT, GAP, MAX_COLUMNS } from './ticker-layout.js'
import stylesheet from './ticker.css'

const h = React.createElement
const LEADING = '[data-conversation-header-leading]'
const TICKER = '[data-stock-watch-ticker]'

/**
 * Where the strip may live: the header's right side, from just right of the
 * tab-row controls to just left of the title-row buttons. The grid grows upward
 * into the title row, so both limits matter.
 */
function measureLayout(header) {
  if (!header) return null
  const headerRect = header.getBoundingClientRect()
  const tabRow = header.querySelector('[data-conversation-tabs]')?.parentElement
  if (!tabRow) {
    const title = header.querySelector('[data-conversation-header-corner]')?.parentElement
    if (!title) return null
    const box = title.getBoundingClientRect()
    return {
      inline: true, target: title, headerHeight: headerRect.height, headerBottom: headerRect.bottom,
      available: Math.min(232, Math.floor(title.clientWidth * .55)),
      rightOffset: Math.max(0, window.innerWidth - (box.right - 6)),
    }
  }
  const rect = tabRow.getBoundingClientRect()
  const controls = [...tabRow.children].filter(child => !child.matches(TICKER))
  const edge = Math.max(rect.left, ...controls
    .map(child => child.getBoundingClientRect()).filter(box => box.top < rect.top + 25).map(box => box.right))
  const rightButtons = [...header.querySelectorAll('button')]
    .filter(node => !tabRow.contains(node))
    .map(node => node.getBoundingClientRect())
    .filter(box => box.width > 0 && box.height > 0 && box.left > headerRect.left + headerRect.width / 2)
  const rightLimit = rightButtons.length ? Math.min(...rightButtons.map(box => box.left)) - 8 : rect.right - 14
  // The overflow badge sits under the header's own "···" control, so it lines up
  // with host chrome instead of leaving a gap at the end of the grid.
  const anchor = rightButtons.length
    ? rightButtons.reduce((best, box) => (box.left <= best.left ? box : best), rightButtons[0])
    : null
  const badgeCenter = anchor ? anchor.left + anchor.width / 2 : rect.right - 24
  const leftLimit = edge + 12
  return {
    inline: false, target: tabRow, headerHeight: headerRect.height, headerBottom: headerRect.bottom,
    available: Math.max(0, rightLimit - leftLimit),
    rightOffset: Math.max(0, window.innerWidth - rightLimit),
    badgeCenter,
  }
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
      const started = performance.now()
      if (!force && started - measuredAt < 200) return
      measuredAt = started
      const leading = Array.from(document.querySelectorAll(LEADING)).find(node => node.closest('header')?.getClientRects().length)
      header = leading?.closest('header')
      const next = measureLayout(header)
      const targets = new Set([header, next?.target, ...Array.from(next?.target?.children ?? []).filter(child => !child.matches(TICKER))].filter(Boolean))
      for (const node of observed) if (!targets.has(node)) { resize.unobserve(node); observed.delete(node) }
      for (const node of targets) if (!observed.has(node)) { resize.observe(node); observed.add(node) }
      setLayout(old => old
        && old.inline === next?.inline
        && old.target === next?.target
        && old.available === next?.available
        && old.headerHeight === next?.headerHeight
        && Math.abs((old.headerBottom ?? 0) - (next?.headerBottom ?? 0)) < 1
        && old.rightOffset === next?.rightOffset
        && Math.abs((old.badgeCenter ?? 0) - (next?.badgeCenter ?? 0)) < 1
        ? old : next)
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
  { row, quote, live, interval, width, fluid, gridRow, gridColumn, openStock, onContextMenu, onUnpin, onReorder, registerChip, onOverflow, localeVersion },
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
    style: fluid ? undefined : { width: width + 'px', gridRow: String(gridRow), gridColumn: String(gridColumn) },
    draggable: true,
    onDragStart: event => {
      event.dataTransfer.effectAllowed = 'move'
      event.dataTransfer.setData('text/plain', row.id)
    },
    onDragOver: event => { event.preventDefault(); event.dataTransfer.dropEffect = 'move' },
    onDrop: event => {
      event.preventDefault()
      const source = event.dataTransfer.getData('text/plain')
      if (source && source !== row.id) onReorder(source, row.id)
    },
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
  && previous.gridRow === next.gridRow
  && previous.gridColumn === next.gridColumn
  && previous.row === next.row
  && previous.localeVersion === next.localeVersion
  && previous.onOverflow === next.onOverflow
  && previous.onReorder === next.onReorder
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
  const dims = layout.inline ? { rows: 1, height: CHIP_HEIGHT, gap: GAP } : rowsFor(layout.headerHeight)
  const rowsAvailable = layout.inline ? 1 : dims.rows
  const grid = gridLayout(widths, { available: layout.available, rows: rowsAvailable, gap: dims.gap, columnsMax: MAX_COLUMNS })
  const visible = rows.slice(0, grid.show)
  const overflow = rows.slice(grid.show)
  const badgeTop = layout.headerBottom - 6 - dims.height / 2 - 12
  const menuId = React.useId()
  const hostDown = issues.some(issue => issue.provider === 'host')
  const gridHeight = grid.rows * dims.height + (grid.rows - 1) * dims.gap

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

  const reorder = React.useCallback((sourceId, targetId) => {
    const index = rows.findIndex(row => row.id === targetId)
    if (index >= 0) store.moveTickerTo(sourceId, index)
  }, [rows, store])

  const chip = (row, fluid, index) => {
    const placement = fluid ? null : gridPlacement(index, grid.columns)
    return h(TickerChip, {
      key: row.id,
      row,
      quote: cached[row.id],
      live: hostDown ? 'provider-error' : live[row.id],
      interval: prefs.settings.interval,
      width: widthById.get(row.id) ?? 110,
      fluid: Boolean(fluid),
      gridRow: placement?.row ?? 0,
      gridColumn: placement?.column ?? 0,
      openStock: id => { setExpanded(false); openStock(id) },
      onContextMenu: openMenu,
      onUnpin: id => store.toggleTicker(id),
      onReorder: reorder,
      registerChip,
      onOverflow: grow,
      localeVersion,
    })
  }

  const hiddenNames = overflow.map(row => label(row, cached[row.id])).join('、')
  const inline = layout.inline
  const style = inline
    ? { '--sw-chip-height': dims.height + 'px', '--sw-chip-gap': dims.gap + 'px' }
    : {
        top: Math.round(layout.headerBottom - gridHeight - 6) + 'px',
        right: Math.round(layout.rightOffset) + 'px',
        gridTemplateColumns: 'repeat(' + grid.columns + ', max-content)',
        gridTemplateRows: 'repeat(' + grid.rows + ', ' + dims.height + 'px)',
        '--sw-chip-height': dims.height + 'px',
        '--sw-chip-gap': dims.gap + 'px',
      }

  return h('div', {
    className: 'sw-ticker', 'data-stock-watch-ticker': '', 'data-inline': inline || undefined,
    'data-up-color': prefs.settings.upColor, role: 'group', 'aria-label': t('ticker.group'), ref: root,
    style,
    onContextMenu: event => event.preventDefault(),
  }, h('style', null, stylesheet), visible.map((row, index) => chip(row, false, index)),
  grid.over && h('button', {
    type: 'button', className: 'sw-ticker-more', ref: trigger, 'aria-controls': expanded ? menuId : undefined,
    'aria-expanded': expanded, 'aria-label': t('ticker.more', { count: overflow.length }), title: hiddenNames,
    style: inline ? undefined : {
      left: Math.round(layout.badgeCenter - 12) + 'px',
      top: Math.round(badgeTop) + 'px',
    },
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
    const enabled = state.prefs.settings.showTicker !== false && state.prefs.ticker.length > 0
    const layout = useTickerLayout(sessionId, enabled)
    const watching = Boolean(sessionId && layout && enabled)
    React.useEffect(() => {
      if (watching) return watchTicker()
    }, [watching])
    if (!watching) return null
    const byId = new Map(state.prefs.rows.map(row => [row.id, row]))
    const rows = state.prefs.ticker.map(id => byId.get(id)).filter(Boolean)
    const host = layout.inline ? layout.target : document.body
    return createPortal(h(TickerStrip, { layout, state, rows, openStock, store, localeVersion }), host)
  }
}
