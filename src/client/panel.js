import React from 'react'
import { createPortal } from 'react-dom'
import { compactCount, direction, displayPct, displayTime, displayValue, INTERVALS, MAX_GROUP_NAME, MAX_GROUPS, SEEDS, symbol } from '../shared/model.js'
import { displayClockSeconds, fullClock } from '../shared/time.js'
import { DEFAULT_GROUP } from './state.js'
import { eventCombo } from '../shared/shortcut.js'
import { strings, t } from './strings.js'
import { manualSortAction, moveItem, sortRows } from './sort.js'
import { quoteStatus, quoteTimeLabel, sameSession, shouldFlash, statusKind, statusText, summarizeQuotes } from './view.js'
import stylesheet from './panel.css'

const h = React.createElement
const groupLabel = group => group?.name || t('group.default')
export const fullTime = fullClock
const currency = id => id.startsWith('HK.') ? 'HKD' : 'CNY'
const priceText = value => displayValue(value, { decimals: Number.isFinite(value) && Math.round(value * 100) !== value * 100 && Math.abs(value * 100 - Math.round(value * 100)) > 1e-6 ? 3 : 2 })
const icons = {
  chart: 'M3 3v14h14M6 13l4-4 3 2 5-6m-3 0h3v3',
  plus: 'M10 4v12M4 10h12',
  refresh: 'M16.9 8a7.1 7.1 0 1 0 .1 4M17 3v5h-5',
  settings: 'M4 5h12M4 10h12M4 15h12M7 3v4m6 1v4m-5 1v4',
  search: 'M15.5 15.5l3 3M16 9a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z',
  close: 'm5 5 10 10M15 5 5 15',
  check: 'm4 10 4 4 8-8',
  sort: 'M4 6h8M4 10h6M4 14h4M15 5v10m0 0 2-2m-2 2-2-2',
  back: 'M12 5 7 10l5 5',
  up: 'M10 16V4M10 4l4 4M10 4 6 8',
  down: 'M10 4v12M10 16l4-4M10 16l-4-4',
}

export function icon(name) {
  return h('svg', { viewBox: '0 0 20 20', width: 17, height: 17, fill: 'none', 'aria-hidden': true },
    h('path', { d: icons[name], stroke: 'currentColor', strokeWidth: 1.65, strokeLinecap: 'round', strokeLinejoin: 'round' }))
}

function IconButton({ name, label, active, ...props }) {
  return h('button', { ...props, type: 'button', className: 'sw-icon-button', title: label, 'aria-label': label, 'data-on': active || undefined }, icon(name))
}

const SOURCE_KEYS = { sina: 'source.sina', tencent: 'source.tencent', host: 'source.host' }
const REASON_KEYS = {
  rate: 'reason.rate', timeout: 'reason.timeout', format: 'reason.format', network: 'reason.network',
  unavailable: 'reason.unavailable', http: 'reason.http', busy: 'reason.busy',
}
const sourceName = provider => SOURCE_KEYS[provider] ? t(SOURCE_KEYS[provider]) : provider
const reasonText = code => REASON_KEYS[code] ? t(REASON_KEYS[code]) : code

function StatusBadge({ token }) {
  if (!token) return null
  return h('span', { className: 'sw-status', 'data-kind': statusKind(token), title: statusText(token) },
    h('span', { className: 'sw-status-dot', 'aria-hidden': true }), statusText(token))
}

export function useFlash(value) {
  const previous = React.useRef(value)
  const [flash, setFlash] = React.useState(false)
  React.useEffect(() => {
    if (shouldFlash(previous.current, value)) {
      previous.current = value
      setFlash(true)
      const timer = setTimeout(() => setFlash(false), 550)
      return () => clearTimeout(timer)
    }
    previous.current = value
  }, [value])
  return flash
}

/** Context menu shared by a row's right-click and the detail's more button. */
function Menu({ x, y, items, onClose, anchor }) {
  const root = React.useRef(null)
  const [point, setPoint] = React.useState({ left: x, top: y })
  React.useLayoutEffect(() => {
    const node = root.current
    if (!node) return
    const box = node.getBoundingClientRect()
    setPoint({
      left: Math.max(6, Math.min(x, window.innerWidth - box.width - 6)),
      top: Math.max(6, Math.min(y, window.innerHeight - box.height - 6)),
    })
    node.querySelector('[role="menuitem"]:not([disabled])')?.focus({ preventScroll: true })
  }, [x, y])
  React.useEffect(() => {
    const outside = event => {
      if (root.current?.contains(event.target)) return
      if (anchor?.contains(event.target)) return
      onClose('outside')
    }
    const keys = event => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onClose('escape')
        return
      }
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
      event.preventDefault()
      const nodes = [...root.current.querySelectorAll('[role="menuitem"]:not([disabled])')]
      const index = nodes.indexOf(document.activeElement)
      nodes[(index + (event.key === 'ArrowDown' ? 1 : -1) + nodes.length) % nodes.length]?.focus({ preventScroll: true })
    }
    const dismiss = () => onClose('outside')
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('keydown', keys, true)
    window.addEventListener('resize', dismiss)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('keydown', keys, true)
      window.removeEventListener('resize', dismiss)
    }
  }, [onClose, anchor])
  return createPortal(h('div', {
    className: 'sw-menu', role: 'menu', ref: root,
    style: { left: point.left + 'px', top: point.top + 'px' },
  }, items.map((item, index) => item.separator
    ? h('div', { key: 'sep' + index, className: 'sw-menu-sep', role: 'separator' })
    : h('button', {
      key: item.key ?? index, type: 'button', role: 'menuitem', className: 'sw-menu-item',
      disabled: item.disabled || undefined, 'data-danger': item.danger || undefined,
      onClick: () => { item.onSelect(); onClose('action') },
    }, item.label))), document.body)
}

/**
 * Actions shared by a row's context menu and the sheet's more menu: pin the row,
 * reorder the list, reorder the pinned ticker (only when pinned) and remove.
 */
/**
 * Sort picker: one row per dimension, with ↓/↑ arrows that pick the direction
 * directly. `anchor` is the trigger button, so clicking it again closes the
 * menu instead of the outside handler swallowing the pointerdown and the click
 * reopening it.
 */
function SortMenu({ x, y, anchor, sort, editing, canEdit, onSelect, onSave, onClose }) {
  const root = React.useRef(null)
  const [point, setPoint] = React.useState({ left: x, top: y })
  React.useLayoutEffect(() => {
    const node = root.current
    if (!node) return
    const box = node.getBoundingClientRect()
    setPoint({
      left: Math.max(6, Math.min(x, window.innerWidth - box.width - 6)),
      top: Math.max(6, Math.min(y, window.innerHeight - box.height - 6)),
    })
    node.querySelector('[role="menuitem"]:not([disabled])')?.focus({ preventScroll: true })
  }, [x, y])
  React.useEffect(() => {
    const outside = event => {
      if (root.current?.contains(event.target)) return
      if (anchor?.contains(event.target)) return
      onClose('outside')
    }
    const keys = event => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      onClose('escape')
    }
    const dismiss = () => onClose('outside')
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('keydown', keys, true)
    window.addEventListener('resize', dismiss)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('keydown', keys, true)
      window.removeEventListener('resize', dismiss)
    }
  }, [onClose, anchor])
  const dimensions = [
    { key: 'manual', label: t('sort.manual'), mode: 'manual', directions: null },
    { key: 'added', label: t('sort.addedShort'), mode: 'added', directions: { desc: 'added', asc: 'addedAsc' } },
    { key: 'name', label: t('sort.nameShort'), mode: 'name', directions: { desc: 'nameDesc', asc: 'name' } },
    { key: 'change', label: t('sort.changeShort'), mode: 'rise', directions: { desc: 'rise', asc: 'fall' } },
  ]
  const isActive = dimension => dimension.directions
    ? Object.values(dimension.directions).includes(sort)
    : sort === 'manual'
  return createPortal(h('div', {
    className: 'sw-menu sw-sort-menu', role: 'menu', ref: root,
    style: { left: point.left + 'px', top: point.top + 'px' },
  },
  editing && h('div', { className: 'sw-sort-hint' }, t('order.editing')),
  dimensions.map(dimension => h('div', {
    key: dimension.key, className: 'sw-sort-row',
    'data-active': isActive(dimension) || undefined,
  },
  h('button', {
    type: 'button', role: 'menuitem', className: 'sw-sort-label',
    title: dimension.key === 'manual' && sort === 'manual' && !editing ? t('order.editHint') : undefined,
    disabled: (editing && dimension.key !== 'manual') || (dimension.key === 'manual' && sort === 'manual' && !editing && !canEdit) || undefined,
    onClick: () => { onSelect(dimension.mode); onClose('action') },
  }, (isActive(dimension) ? '✓ ' : '') + dimension.label),
  dimension.directions && !editing && h('button', {
    type: 'button', className: 'sw-sort-dir', 'aria-label': t('sort.descToggle'),
    'data-on': sort === dimension.directions.desc || undefined,
    onClick: () => { onSelect(dimension.directions.desc); onClose('action') },
  }, '↓'),
  dimension.directions && !editing && h('button', {
    type: 'button', className: 'sw-sort-dir', 'aria-label': t('sort.ascToggle'),
    'data-on': sort === dimension.directions.asc || undefined,
    onClick: () => { onSelect(dimension.directions.asc); onClose('action') },
  }, '↑'))),
  h('div', { className: 'sw-menu-sep', role: 'separator' }),
  h('button', {
    type: 'button', role: 'menuitem', className: 'sw-menu-item',
    disabled: sort === 'manual' || editing || undefined,
    onClick: () => { onSave(); onClose('action') },
  }, t('sort.save'))), document.body)
}
function rowActions({ row, pinned, position, length, tickerIndex, tickerLength, onTicker, groupCount, memberships, store, onRemove, onRemoveAll, onMoveTo }) {
  const actions = [
    {
      key: 'ticker',
      label: onTicker ? t('action.tickerOn') : t('action.tickerOff'),
      onSelect: () => store.toggleTicker(row.id),
    },
  ]
  if (groupCount > 1) actions.push({ key: 'group', label: t('group.moveTo'), onSelect: onMoveTo })
  actions.push(
    { key: 'pin', label: pinned ? t('action.unpin') : t('action.pin'), onSelect: () => store.pin(row.id) },
    { key: 'up', label: t('action.moveUp'), disabled: position <= 0, onSelect: () => store.move(row.id, -1) },
    { key: 'down', label: t('action.moveDown'), disabled: position >= length - 1, onSelect: () => store.move(row.id, 1) },
  )
  if (tickerIndex >= 0) {
    actions.push(
      { key: 'ticker-up', label: t('action.tickerMoveUp'), disabled: tickerIndex <= 0, onSelect: () => store.moveTicker(row.id, -1) },
      { key: 'ticker-down', label: t('action.tickerMoveDown'), disabled: tickerIndex >= tickerLength - 1, onSelect: () => store.moveTicker(row.id, 1) },
    )
  }
  actions.push({ key: 'sep', separator: true })
  actions.push({
    key: 'remove',
    label: memberships > 1 ? t('action.removeGroup') : t('action.remove'),
    danger: true,
    onSelect: onRemove,
  })
  if (memberships > 1) {
    actions.push({ key: 'remove-all', label: t('action.removeAll'), danger: true, onSelect: onRemoveAll })
  }
  return actions
}

const QuoteRow = React.memo(function QuoteRow({ row, quote, status, selected, pinned, editing, locked, dragging, detailId, menuOpen, batching, picked, onSelect, onContext, onMore, onDragDown, onPick, localeVersion }) {
  const flash = useFlash(quote?.last)
  const now = Date.now()
  const currentSession = quote ? sameSession(quote.quoteAt, now) : false
  const pctText = currentSession ? displayPct(quote?.changePct) : '—'
  const amountText = currentSession ? displayValue(quote?.change, { sign: true }) : '—'
  const name = quote?.name || row.name || row.id
  const previousSession = quote && !currentSession && quote.changePct != null
    ? t('row.previousSession', { pct: displayPct(quote.changePct) })
    : undefined
  return h('li', {
    className: 'sw-row', 'data-symbol': row.id,
    'data-selected': selected || undefined, 'data-pinned': pinned || undefined, 'data-flash': flash || undefined,
    'data-editing': editing || undefined, 'data-locked': locked || undefined, 'data-dragging': dragging || undefined,
    'data-batch': batching || undefined, 'data-picked': picked || undefined,
    onClick: batching ? () => onPick(row.id) : undefined,
  },
  batching && h('span', { className: 'sw-batch-check', 'data-on': picked || undefined, 'aria-hidden': true }, picked ? icon('check') : null),
  editing && h('button', {
    type: 'button', className: 'sw-drag-handle', tabIndex: -1,
    title: t('order.editing'), 'aria-label': t('order.editing'),
    disabled: locked || undefined,
    onPointerDown: event => { if (!locked) onDragDown(row, event) },
  }, '⋮⋮'),
  h('button', {
    type: 'button', className: 'sw-quote', 'aria-current': selected || undefined, 'aria-label': name, 'aria-pressed': batching ? Boolean(picked) : undefined,
    'aria-expanded': selected, 'aria-controls': selected ? detailId : undefined,
    onClick: () => { if (editing || batching) return; onSelect(row.id) },
    onContextMenu: event => { event.preventDefault(); event.stopPropagation(); if (!editing && !batching) onContext(row, event) },
  },
  h('span', { className: 'sw-identity' },
    h('span', { className: 'sw-name', title: name }, name),
    h('span', { className: 'sw-code' },
      h('span', { className: 'sw-code-text' }, row.market + ' ' + row.code),
      h(StatusBadge, { token: status }))),
  h('span', { className: 'sw-price' }, priceText(quote?.last)),
  h('span', { className: 'sw-move', 'data-side': direction(currentSession ? quote?.changePct : null), title: previousSession },
    h('span', { className: 'sw-move-pct' }, pctText),
    h('span', { className: 'sw-move-amount' }, amountText))),
  !editing && !batching && h('button', {
    type: 'button', className: 'sw-row-actions', 'aria-haspopup': 'menu', 'aria-expanded': menuOpen || undefined,
    title: t('action.more'), 'aria-label': t('action.more'),
    onClick: event => { event.stopPropagation(); onMore(row, event.currentTarget) },
  }, '⋯'))
}, (previous, next) => previous.quote === next.quote
  && previous.status === next.status
  && previous.selected === next.selected
  && previous.pinned === next.pinned
  && previous.editing === next.editing
  && previous.batching === next.batching
  && previous.picked === next.picked
  && previous.locked === next.locked
  && previous.dragging === next.dragging
  && previous.menuOpen === next.menuOpen
  && previous.row === next.row
  && previous.onContext === next.onContext
  && previous.onMore === next.onMore
  && previous.localeVersion === next.localeVersion)

/** Bottom sheet: the selected stock's facts, pinned in place under the list. */
function Detail({
  row, quote, pinned, position, length, tickerIndex, tickerLength, groupCount, memberships,
  onTicker, store, onClose, onRequestRemove, onMoveTo, localeVersion, closing, onClosed,
}) {
  const [menuAt, setMenuAt] = React.useState(null)
  const more = React.useRef(null)
  const sheet = React.useRef(null)
  const name = quote?.name || row.name || row.id
  const closeMenu = React.useCallback(reason => {
    setMenuAt(null)
    if (reason !== 'outside') more.current?.focus({ preventScroll: true })
  }, [])
  const openMenu = React.useCallback(() => {
    const box = more.current?.getBoundingClientRect()
    setMenuAt(box ? { x: Math.max(6, box.right - 168), y: box.bottom + 4 } : { x: window.innerWidth - 180, y: 160 })
  }, [])

  React.useEffect(() => {
    setMenuAt(null)
    sheet.current?.scrollTo?.({ top: 0 })
  }, [row.id])
  React.useLayoutEffect(() => {
    const el = sheet.current
    if (!el || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return
    const height = el.getBoundingClientRect().height
    if (!height) return
    el.style.overflow = 'hidden'
    const animation = el.animate([
      { height: '0px', opacity: 0, paddingTop: '0px', paddingBottom: '0px', borderTopWidth: '0px', marginTop: '0px', marginBottom: '0px', marginLeft: '0px', marginRight: '0px' },
      { height: height + 'px', opacity: 1, paddingTop: '12px', paddingBottom: '14px', borderTopWidth: '1px', marginTop: '8px', marginBottom: '10px', marginLeft: '12px', marginRight: '12px' },
    ], { duration: 260, easing: 'cubic-bezier(.22,1,.36,1)' })
    animation.finished.then(() => { el.style.overflow = '' }).catch(() => {})
  }, [])
  React.useEffect(() => {
    if (!closing) return undefined
    const el = sheet.current
    if (!el) return undefined
    const height = el.getBoundingClientRect().height
    el.style.overflow = 'hidden'
    const animation = el.animate([
      { height: height + 'px', opacity: 1, paddingTop: '12px', paddingBottom: '14px', borderTopWidth: '1px', marginTop: '8px', marginBottom: '10px', marginLeft: '12px', marginRight: '12px' },
      { height: '0px', opacity: 0, paddingTop: '0px', paddingBottom: '0px', borderTopWidth: '0px', marginTop: '0px', marginBottom: '0px', marginLeft: '0px', marginRight: '0px' },
    ], { duration: 220, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' })
    let done = false
    const finish = () => { if (done) return; done = true; onClosed?.() }
    animation.finished.then(finish, () => {})
    const timer = setTimeout(finish, 400)
    return () => { clearTimeout(timer); animation.cancel(); el.style.overflow = '' }
  }, [closing])
  const requestMove = React.useCallback(() => {
    const box = more.current?.getBoundingClientRect()
    onMoveTo(box ? Math.max(6, box.right - 168) : window.innerWidth - 180, box ? box.bottom + 4 : 160)
  }, [onMoveTo])
  const facts = [
    [t('row.prevClose'), priceText(quote?.previousClose)],
    [t('row.open'), priceText(quote?.open)],
    [t('row.high'), priceText(quote?.high)],
    [t('row.low'), priceText(quote?.low)],
    [t('row.change'), displayValue(quote?.change, { sign: true })],
    [t('row.amount'), compactCount(quote?.amount)],
    [t('row.volume'), compactCount(quote?.volume)],
    [t('row.currency'), currency(row.id)],
  ]
  return h('div', {
    className: 'sw-detail', role: 'region', 'aria-label': name, id: 'sw-detail-' + row.id, ref: sheet,
    'data-closing': closing || undefined,
    onKeyDown: event => { if (event.key === 'Escape') { event.stopPropagation(); onClose() } },
  },
    h('div', { className: 'sw-detail-head' },
      h('span', { className: 'sw-detail-name' }, name),
      h('button', {
        type: 'button', className: 'sw-pin', 'data-on': onTicker || undefined,
        'aria-pressed': Boolean(onTicker),
        title: onTicker ? t('action.tickerOn') : t('action.tickerOff'),
        'aria-label': onTicker ? t('action.tickerOn') : t('action.tickerOff'),
        onClick: () => store.toggleTicker(row.id),
      }, onTicker
        ? h(React.Fragment, null, icon('check'), t('detail.pinned'))
        : t('action.pinShort')),
      h('div', { className: 'sw-detail-actions' },
        h('div', { className: 'sw-more-wrap' },
          h('button', {
            type: 'button', className: 'sw-more', ref: more, 'aria-haspopup': 'menu', 'aria-expanded': Boolean(menuAt),
            title: t('action.more'), 'aria-label': t('action.more'), onClick: () => { if (menuAt) closeMenu('escape'); else openMenu() },
          }, '⋯')),
        h('button', {
          type: 'button', className: 'sw-close',
          title: t('action.closeDetail'), 'aria-label': t('action.closeDetail'), onClick: onClose,
        }, '×'))),

    h('div', { className: 'sw-facts' },
      facts.map(([label, value], index) => h('div', { key: index, className: 'sw-fact' },
        h('dt', null, label), h('dd', null, value)))),
    h('div', { className: 'sw-detail-times' },
      h('p', { title: t('row.timeTitle', { time: fullTime(quote?.quoteAt) }) },
        t('row.quote', { time: quoteTimeLabel(quote?.quoteAt) }) + (quote ? ' · ' + sourceName(quote.provider) : '')),
      h('p', { title: t('row.timeTitle', { time: fullTime(quote?.fetchedAt) }) },
        t('row.fetched', { time: quoteTimeLabel(quote?.fetchedAt) }))),
    menuAt && h(Menu, {
      x: menuAt.x, y: menuAt.y, anchor: more.current,
      items: rowActions({
        row, pinned, position, length, tickerIndex, tickerLength, onTicker, groupCount, memberships, store,
        onRemove: () => onRequestRemove('group'),
        onRemoveAll: () => onRequestRemove('all'),
        onMoveTo: requestMove,
      }),
      onClose: closeMenu,
    }))
}

function TickerSettings({ prefs, cached, store }) {
  const rows = new Map(prefs.rows.map(row => [row.id, row]))
  return h('section', { className: 'sw-section' },
    h('h4', null, t('ticker.section')),
    h('div', { className: 'sw-section-body' },
      prefs.ticker.length ? h('div', { className: 'sw-ticker-list' }, prefs.ticker.map((id, index) => {
        const name = cached[id]?.name || rows.get(id)?.name || id
        return h('div', { className: 'sw-ticker-row', key: id },
          h('span', { className: 'sw-ticker-name', title: name }, name),
          h(IconButton, { name: 'up', label: t('action.moveUpNamed', { name }), disabled: index === 0, onClick: () => store.moveTicker(id, -1) }),
          h(IconButton, { name: 'down', label: t('action.moveDownNamed', { name }), disabled: index === prefs.ticker.length - 1, onClick: () => store.moveTicker(id, 1) }),
          h(IconButton, { name: 'close', label: t('menu.unpin') + ' ' + name, onClick: () => store.toggleTicker(id) }))
      })) : h('p', { className: 'sw-section-empty' }, t('ticker.empty'))))
}
function ShortcutField({ label, hint, value, onChange }) {
  const [recording, setRecording] = React.useState(false)
  React.useEffect(() => {
    if (!recording) return
    const onKey = event => {
      event.preventDefault()
      event.stopPropagation()
      if (event.key === 'Escape') { setRecording(false); return }
      const combo = eventCombo(event)
      if (!combo) return
      onChange(combo)
      setRecording(false)
    }
    document.addEventListener('keydown', onKey, true)
    return () => document.removeEventListener('keydown', onKey, true)
  }, [recording, onChange])
  return h('div', { className: 'sw-setting' },
    h('div', { className: 'sw-setting-copy' },
      h('span', { className: 'sw-setting-label' }, label),
      h('small', null, hint)),
    h('button', {
      type: 'button', className: 'sw-shortcut', 'data-recording': recording || undefined,
      'aria-label': label, onClick: () => setRecording(!recording),
    }, recording ? t('settings.shortcut.press') : (value || t('settings.shortcut.none'))),
    h('button', {
      type: 'button', className: 'sw-text sw-setting-clear',
      disabled: !value || recording, onClick: () => onChange(null),
    }, t('settings.shortcut.clear')))
}

/** Group management in settings, using the same row grammar as the ticker list. */
function GroupsSection({ prefs, store, onConfirmGroup }) {
  const [name, setName] = React.useState('')
  const [notice, setNotice] = React.useState(null)
  const groups = prefs.groups
  const full = groups.length >= MAX_GROUPS

  function addGroup() {
    if (!name.trim()) return
    const created = store.createGroup(name)
    if (!created) {
      setNotice(t('error.groupLimit', { count: MAX_GROUPS }))
      return
    }
    setName('')
    setNotice(t('group.added', { name: created.name }))
  }

  function rename(group, value) {
    const clean = value.trim()
    if (!clean || clean === (group.name || '')) return
    if (!store.renameGroup(group.id, clean)) setNotice(t('group.renameFailed'))
  }

  return h('section', { className: 'sw-section' },
    h('h4', null, t('group.manage')),
    h('div', { className: 'sw-section-body' },
      h('div', { className: 'sw-ticker-list' },
        groups.map((group, index) => h('div', {
          key: group.id + ':' + (group.name || ''), className: 'sw-ticker-row',
        },
        h('input', {
          className: 'sw-group-name', defaultValue: group.name || '', placeholder: t('group.default'),
          maxLength: MAX_GROUP_NAME, 'aria-label': t('group.rename'), title: t('group.count', { name: groupLabel(group), count: group.ids.length }),
          onBlur: event => rename(group, event.target.value),
          onKeyDown: event => {
            if (event.key === 'Enter') {
              event.preventDefault()
              event.currentTarget.blur()
            } else if (event.key === 'Escape') {
              event.stopPropagation()
              event.currentTarget.value = group.name || ''
              event.currentTarget.blur()
            }
          },
        }),
        h(IconButton, {
          name: 'up', label: t('action.moveUpNamed', { name: groupLabel(group) }),
          disabled: group.id === DEFAULT_GROUP || index <= 1,
          onClick: () => store.moveGroup(group.id, -1),
        }),
        h(IconButton, {
          name: 'down', label: t('action.moveDownNamed', { name: groupLabel(group) }),
          disabled: index === 0 || index >= groups.length - 1,
          onClick: () => store.moveGroup(group.id, 1),
        }),
        h(IconButton, {
          name: 'close', label: t('group.deleteNamed', { name: groupLabel(group) }),
          disabled: group.id === DEFAULT_GROUP, onClick: () => onConfirmGroup(group.id),
        }))),
        h('div', { className: 'sw-ticker-row' },
          h('input', {
            className: 'sw-group-name', value: name, maxLength: MAX_GROUP_NAME,
            placeholder: t('group.new'), 'aria-label': t('group.new'),
            onChange: event => setName(event.target.value),
            onKeyDown: event => {
              if (event.key === 'Enter') {
                event.preventDefault()
                addGroup()
              }
            },
          }),
          h(IconButton, {
            name: 'plus', label: t('group.add'),
            disabled: !name.trim() || full, onClick: addGroup,
          }))),


      full && h('p', { className: 'sw-section-note' }, t('error.groupLimit', { count: MAX_GROUPS })),
      notice && h('p', { className: 'sw-section-note', role: 'status' }, notice)))
}
function SettingsView({ prefs, cached, stats, store, onDone, onConfirmGroup }) {
  const [draft, setDraft] = React.useState('')
  const [transfer, setTransfer] = React.useState(null)
  const [copied, setCopied] = React.useState(false)

  async function copyAll() {
    const text = JSON.stringify(store.exportPrefs(), null, 2)
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTransfer(null)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      setDraft(text)
      setTransfer({ fallback: true })
    }
  }

  function runImport() {
    const result = store.importPrefs(draft)
    setTransfer(result ? { added: result.added, skipped: result.skipped } : { invalid: true })
    if (result?.added) setDraft('')
  }

  return h('div', { className: 'sw-settings-view' },
    h('div', { className: 'sw-settings-head' },
      h(IconButton, { name: 'back', label: t('action.back'), onClick: onDone }),
      h('h3', null, t('settings.title')),
      h('div', { className: 'sw-spacer' }),
      h('button', { type: 'button', className: 'sw-text sw-settings-done', onClick: onDone }, t('settings.done'))),
    h(GroupsSection, { prefs, store, onConfirmGroup }),
    h('section', { className: 'sw-section' },
      h('h4', null, t('settings.quote')),
      h('div', { className: 'sw-section-body' },
        h('div', { className: 'sw-setting' },
          h('span', { className: 'sw-setting-label' }, t('settings.interval')),
          h('select', {
            className: 'sw-select', value: prefs.settings.interval,
            onChange: e => store.configure({ interval: Number(e.target.value) }),
          }, INTERVALS.map(value => h('option', { key: value, value }, t('settings.interval.option', { seconds: value }))))),
        h('div', { className: 'sw-setting' },
          h('span', { className: 'sw-setting-label' }, t('settings.upColor')),
          h('select', {
            className: 'sw-select', value: prefs.settings.upColor,
            onChange: e => store.configure({ upColor: e.target.value }),
          }, h('option', { value: 'red' }, t('settings.upColor.red')), h('option', { value: 'green' }, t('settings.upColor.green')))),
        h(ShortcutField, {
          label: t('settings.shortcut'), hint: t('settings.shortcut.hint'),
          value: prefs.settings.shortcut,
          onChange: combo => store.configure({ shortcut: combo }),
        }),
        h(ShortcutField, {
          label: t('settings.tickerShortcut'), hint: t('settings.tickerShortcut.hint'),
          value: prefs.settings.tickerShortcut,
          onChange: combo => store.configure({ tickerShortcut: combo }),
        }))),
    h(TickerSettings, { prefs, cached, store }),
    h('section', { className: 'sw-section' },
      h('h4', null, t('settings.data')),
      h('div', { className: 'sw-section-body' },
        h('div', { className: 'sw-setting' },
          h('span', { className: 'sw-setting-label' }, t('settings.exportLabel')),
          h('button', { type: 'button', className: 'sw-button', onClick: copyAll }, copied ? t('settings.copied') : t('settings.export'))),
        h('textarea', {
          className: 'sw-import', rows: 3, value: draft, placeholder: t('settings.importPlaceholder'),
          'aria-label': t('settings.import'), onChange: e => setDraft(e.target.value),
        }),
        h('div', { className: 'sw-setting sw-setting-actions' },
          h('button', { type: 'button', className: 'sw-button', disabled: !draft.trim(), onClick: runImport }, t('settings.importRun'))),
        transfer && h('p', { className: 'sw-section-note', role: 'status' },
          transfer.invalid ? t('settings.importInvalid')
            : transfer.fallback ? t('settings.exportFallback')
              : transfer.added === 0 && !transfer.skipped ? t('settings.importEmpty')
                : t('settings.importResult', { added: transfer.added ?? 0, skipped: transfer.skipped ?? 0 })))),
    h('section', { className: 'sw-section' },
      h('h4', null, t('settings.stats')),
      h('div', { className: 'sw-section-body' },
        h('p', { className: 'sw-section-note' }, t('settings.statsValue', { opened: stats.opened, refreshes: stats.refreshes, failures: stats.failures })))),
    h('p', { className: 'sw-settings-note' }, t('settings.source')),
    h('p', { className: 'sw-settings-note' }, t('settings.disclaimer')))
}
/** Single bottom confirmation bar used by every destructive action. */
function ConfirmBar({ view, onCancel }) {
  const root = React.useRef(null)
  const cancel = React.useRef(null)
  React.useEffect(() => { cancel.current?.focus({ preventScroll: true }) }, [view.text])
  React.useEffect(() => {
    const onKey = event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onCancel() } }
    const outside = event => { if (!root.current?.contains(event.target)) onCancel() }
    document.addEventListener('keydown', onKey, true)
    document.addEventListener('pointerdown', outside, true)
    return () => {
      document.removeEventListener('keydown', onKey, true)
      document.removeEventListener('pointerdown', outside, true)
    }
  }, [onCancel])
  return h('div', { className: 'sw-confirmbar', role: 'alert', ref: root },
    h('span', { className: 'sw-confirmbar-text' }, view.text),
    h('div', { className: 'sw-confirmbar-actions' },
      h('button', { type: 'button', className: 'sw-text', ref: cancel, onClick: onCancel }, t('action.cancel')),
      h('button', { type: 'button', className: 'sw-confirmbar-ok', onClick: () => view.run() }, t('confirm.delete'))))
}
export function createPanel({ store, api, refresh, watchPanel }) {
  return function Panel({ useTabInfo, tabInfo }) {
    // DSH 0.3 injects the tab hook as `tabInfo`; 0.2 named it `useTabInfo`.
    const useTab = tabInfo ?? useTabInfo ?? (() => ({}))
    const { tab = {} } = useTab()
    const state = React.useSyncExternalStore(store.subscribe, store.get)
    const localeVersion = React.useSyncExternalStore(strings.subscribe, strings.version)
    const [searching, setSearching] = React.useState(false)
    const [searchClosing, setSearchClosing] = React.useState(false)
    const [showSettings, setShowSettings] = React.useState(false)
    const [selected, setSelected] = React.useState(null)
    const [confirm, setConfirm] = React.useState(null)
    const [undo, setUndo] = React.useState(null)
    const [detailClosing, setDetailClosing] = React.useState(false)
    const [rowMenu, setRowMenu] = React.useState(null)
    const [groupDraft, setGroupDraft] = React.useState(null)
    const [groupMenu, setGroupMenu] = React.useState(null)
    const [moveMenu, setMoveMenu] = React.useState(null)
    const [query, setQuery] = React.useState('')
    const [lookup, setLookup] = React.useState({ key: '', matches: [], issue: null })
    const [finding, setFinding] = React.useState(false)
    const [sort, setSort] = React.useState('manual')
    const [sortMenu, setSortMenu] = React.useState(null)
    const [editing, setEditing] = React.useState(false)
    const [draftOrder, setDraftOrder] = React.useState([])
    const [dragId, setDragId] = React.useState(null)
    const [batching, setBatching] = React.useState(false)
    const [batchPicked, setBatchPicked] = React.useState(() => new Set())
    const [hint, setHint] = React.useState(null)
    const dragRef = React.useRef(null)
    const hintTimer = React.useRef(null)
    const [stripEdges, setStripEdges] = React.useState({ left: false, right: false })
    const queryRef = React.useRef(null)
    const stripRef = React.useRef(null)
    const listRef = React.useRef(null)
    const searchRef = React.useRef(null)
    const panelRef = React.useRef(null)
    const breadthRef = React.useRef(null)
    const [popTop, setPopTop] = React.useState(null)
    const scrollByGroup = React.useRef(new Map())
    const { prefs, cached, live, issues, loading, lastChecked, error, stats, recents } = state

    React.useEffect(() => {
      if (tab.visible) return watchPanel()
    }, [tab.visible])
    React.useEffect(() => {
      if (searching) queryRef.current?.focus({ preventScroll: true })
    }, [searching])
    React.useEffect(() => {
      if (!searching) return
      const outside = event => {
        if (searchRef.current?.contains(event.target)) return
        if (event.target.closest?.('[data-search-field], .sw-search-box')) return
        closeSearch()
      }
      document.addEventListener('pointerdown', outside, true)
      return () => document.removeEventListener('pointerdown', outside, true)
    }, [searching])
    React.useEffect(() => {
      const trimmed = query.trim()
      if (!searching || !trimmed) {
        setLookup({ key: '', matches: [], issue: null })
        setFinding(false)
        return
      }
      const controller = new AbortController()
      setFinding(true)
      const timer = setTimeout(async () => {
        try {
          const result = await api('search', trimmed, controller.signal)
          if (!controller.signal.aborted) setLookup({ ...result, key: trimmed })
        } catch (error) {
          if (!controller.signal.aborted) {
            setLookup({ key: trimmed, matches: [], issue: typeof error?.code === 'string' ? error.code : 'unavailable' })
          }
        } finally {
          if (!controller.signal.aborted) setFinding(false)
        }
      }, 300)
      return () => { clearTimeout(timer); controller.abort() }
    }, [query, searching])

    const trimmedQuery = query.trim()
    const resultForQuery = lookup.key === trimmedQuery ? lookup : { matches: [], issue: null }
    const waiting = !!trimmedQuery && (finding || lookup.key !== trimmedQuery)
    const normalized = symbol(trimmedQuery)
    const candidates = new Map()
    if (normalized) candidates.set(normalized.id, normalized)
    if (!waiting) for (const row of resultForQuery.matches) candidates.set(row.id, row)
    const groups = prefs.groups
    const activeGroup = groups.find(group => group.id === prefs.activeGroup) ?? groups[0]
    const watched = new Set(activeGroup.ids)
    const membershipsOf = id => groups.filter(group => group.ids.includes(id)).length
    const rowsById = new Map(prefs.rows.map(row => [row.id, row]))
    const baseRows = [...new Set(activeGroup.ids)].map(id => rowsById.get(id)).filter(Boolean)
    const position = new Map(activeGroup.ids.map((id, index) => [id, index]))
    const rowIndex = new Map(prefs.rows.map((row, position) => [row.id, position]))
    const rows = sortRows(baseRows, { sort, cached, pinned: prefs.pinned, order: rowIndex })
    const displayRows = editing ? draftOrder.map(id => rowsById.get(id)).filter(Boolean) : rows
    const groupName = groupLabel
    const breadth = summarizeQuotes(rows, cached)
    const selectedRow = rows.find(row => row.id === selected) ?? null
    const allBatchPicked = rows.length > 0 && rows.every(row => batchPicked.has(row.id))

    const confirmView = (() => {
      if (!confirm) return null
      if (confirm.type === 'remove') {
        return {
          text: confirm.scope === 'all' ? t('row.confirmAll') : t('row.confirm'),
          run: () => {
            const snapshot = store.capture()
            if (store.remove(confirm.id, confirm.scope)) setUndo({ message: t('undo.removed'), snapshot, key: Date.now() })
            setConfirm(null)
          },
        }
      }
      if (confirm.type === 'group') {
        const target = groups.find(group => group.id === confirm.id)
        if (!target) return null
        const exclusive = target.ids.filter(id => !groups.some(group => group.id !== target.id && group.ids.includes(id))).length
        return {
          text: t('group.deleteConfirm', { name: groupLabel(target), count: exclusive, target: groupLabel(groups[0]) }),
          run: () => {
            const snapshot = store.capture()
            if (store.removeGroup(confirm.id)) setUndo({ message: t('undo.groupRemoved', { name: groupLabel(target) }), snapshot, key: Date.now() })
            setConfirm(null)
          },
        }
      }
      if (confirm.type === 'batch') {
        return {
          text: t('batch.confirm', { count: batchPicked.size }) + ' ' + t('batch.confirmNote'),
          run: () => confirmBatchDelete(),
        }
      }
      return null
    })()
    const cancelConfirm = React.useCallback(() => setConfirm(null), [])
    const undoDelete = React.useCallback(() => {
      if (!undo) return
      if (store.restore(undo.snapshot)) setUndo(null)
    }, [undo, store])
    React.useEffect(() => {
      if (!undo) return undefined
      const timer = setTimeout(() => setUndo(null), 5000)
      return () => clearTimeout(timer)
    }, [undo])
    React.useEffect(() => {
      if (selected && !rows.some(row => row.id === selected)) {
        setSelected(null)
        setDetailClosing(false)
        setConfirm(null)
      }
    }, [rows, selected])
    React.useEffect(() => {
      const target = tab.visible ? tab.navigation?.params?.symbol : null
      if (!target) return
      setSelected(target)
      setDetailClosing(false)
      const node = listRef.current?.querySelector('[data-symbol="' + target + '"]')
      node?.scrollIntoView({ block: 'nearest' })
    }, [tab.visible, tab.navigation?.revision])

    const issue = issues[0] ?? null
    const failure = issue || error
    const footerTone = loading ? 'busy' : (failure ? 'warn' : 'idle')

    function add(row) {
      if (store.add(row)) {
        closeSearch()
        void refresh()
      }
    }

    function finishCloseSearch() {
      setSearchClosing(false)
      setQuery('')
      setSearching(false)
      queryRef.current?.blur()
    }

    function closeSearch() {
      if (searchClosing) return
      if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) { finishCloseSearch(); return }
      setSearchClosing(true)
    }

    React.useEffect(() => {
      if (!searchClosing) return undefined
      const timer = setTimeout(finishCloseSearch, 800)
      return () => clearTimeout(timer)
    }, [searchClosing])
    React.useEffect(() => {
      if (!searching && searchClosing) setSearchClosing(false)
    }, [searching, searchClosing])
    function requestCloseDetail() {
      if (detailClosing) return
      if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) { setSelected(null); setConfirm(null); return }
      setConfirm(null)
      setDetailClosing(true)
    }

    function finishCloseDetail() {
      setDetailClosing(false)
      setSelected(null)
      setConfirm(null)
    }

    function openRecent(id) {
      setSelected(id)
      setDetailClosing(false)
      setConfirm(null)
      closeSearch()
    }

    function switchGroup(id) {
      if (id === activeGroup.id) return
      store.setActiveGroup(id)
      setSelected(null)
      setDetailClosing(false)
      setConfirm(null)
      setRowMenu(null)
      setMoveMenu(null)
      setGroupMenu(null)
      setConfirm(null)
      setBatching(false)
      setBatchPicked(new Set())
      setConfirm(null)
    }

    function startBatch() {
      setBatching(true)
      setBatchPicked(new Set())
      setConfirm(null)
      setSelected(null)
      setDetailClosing(false)
      setConfirm(null)
      setShowSettings(false)
      setSearching(false)
      setSearchClosing(false)
      setRowMenu(null)
      setGroupMenu(null)
      setSortMenu(null)
      setMoveMenu(null)
      setConfirm(null)
      setGroupDraft(null)
      if (editing) cancelOrderEdit()
    }

    function stopBatch() {
      setBatching(false)
      setBatchPicked(new Set())
      setConfirm(null)
    }

    function toggleBatchPick(id) {
      setBatchPicked(current => {
        const next = new Set(current)
        if (next.has(id)) next.delete(id)
        else next.add(id)
        return next
      })
      setConfirm(null)
    }

    function toggleBatchAll() {
      setBatchPicked(current => current.size >= rows.length ? new Set() : new Set(rows.map(row => row.id)))
      setConfirm(null)
    }

    function confirmBatchDelete() {
      const ids = [...batchPicked].filter(id => rowsById.has(id))
      if (!ids.length) return
      const snapshot = store.capture()
      if (!store.removeMany(ids, 'all')) return
      setUndo({ message: t('undo.batchRemoved', { count: ids.length }), snapshot, key: Date.now() })
      stopBatch()
    }

    function startCreate(moveStockId = null) {
      setGroupDraft({ id: null, value: '', moveStockId })
    }

    function startRename(group) {
      setGroupDraft({ id: group.id, value: group.name, moveStockId: null })
    }

    function commitGroupDraft() {
      const draft = groupDraft
      if (!draft) return
      const name = draft.value.trim()
      setGroupDraft(null)
      if (!name) return
      if (draft.id) store.renameGroup(draft.id, name)
      else store.createGroup(name, draft.moveStockId ?? null)
    }

    function openMoveMenu(stockId, x, y) {
      setMoveMenu({ stockId, x, y })
    }

    function groupInput() {
      return h('input', {
        className: 'sw-group-input', autoFocus: true, maxLength: MAX_GROUP_NAME,
        value: groupDraft.value, placeholder: t('group.namePlaceholder'),
        'aria-label': t('group.namePlaceholder'),
        onChange: event => setGroupDraft({ ...groupDraft, value: event.target.value }),
        onKeyDown: event => {
          if (event.key === 'Enter') { event.preventDefault(); commitGroupDraft() }
          else if (event.key === 'Escape') { event.stopPropagation(); setGroupDraft(null) }
        },
      })
    }

    React.useEffect(() => {
      const wrap = listRef.current
      if (!wrap) return
      wrap.scrollTop = scrollByGroup.current.get(activeGroup.id) ?? 0
    }, [activeGroup.id])

    const saveCustomOrder = React.useCallback(() => {
      store.setGroupOrder(rows.map(row => row.id))
      setSort('manual')
    }, [rows, store])
    const openSortMenu = React.useCallback(element => {
      const box = element?.getBoundingClientRect?.()
      setSortMenu(box ? { x: Math.max(6, box.right - 170), y: box.bottom + 4, anchor: element } : { x: 120, y: 70, anchor: null })
    }, [])

    const showHint = React.useCallback(text => {
      setHint(text)
      clearTimeout(hintTimer.current)
      hintTimer.current = setTimeout(() => setHint(null), 4000)
    }, [])
    const beginOrderEdit = React.useCallback(() => {
      setHint(null)
      const pinnedId = prefs.pinned
      const ids = activeGroup.ids.filter(id => id !== pinnedId)
      setDraftOrder(pinnedId && activeGroup.ids.includes(pinnedId) ? [pinnedId, ...ids] : [...activeGroup.ids])
      setSort('manual')
      setEditing(true)
    }, [activeGroup, prefs.pinned])

    const cancelOrderEdit = React.useCallback(() => {
      dragRef.current = null
      setDragId(null)
      setEditing(false)
    }, [])

    const saveOrderEdit = React.useCallback(() => {
      dragRef.current = null
      setDragId(null)
      store.setGroupOrder(draftOrder)
      setEditing(false)
    }, [draftOrder, store])

    const startDrag = React.useCallback((row, event) => {
      event.preventDefault()
      event.stopPropagation()
      dragRef.current = { id: row.id, pointerId: event.pointerId }
      setDragId(row.id)
      event.currentTarget.setPointerCapture?.(event.pointerId)
    }, [])

    const moveDrag = React.useCallback(event => {
      const drag = dragRef.current
      const list = listRef.current
      if (!drag || !list) return
      const nodes = [...list.querySelectorAll('.sw-row')]
      const target = nodes.findIndex(node => {
        const rect = node.getBoundingClientRect()
        return event.clientY < rect.top + rect.height / 2
      })
      const index = target === -1 ? nodes.length - 1 : target
      setDraftOrder(current => {
        const from = current.indexOf(drag.id)
        const floor = prefs.pinned && current[0] === prefs.pinned ? 1 : 0
        const to = Math.max(floor, Math.min(index, current.length - 1))
        return from === -1 || from === to ? current : moveItem(current, from, to)
      })
    }, [prefs.pinned])

    const endDrag = React.useCallback(() => {
      dragRef.current = null
      setDragId(null)
    }, [])

    React.useEffect(() => () => clearTimeout(hintTimer.current), [])
    React.useEffect(() => {
      if (!editing) return
      cancelOrderEdit()
    }, [showSettings, searching, activeGroup.id])
    React.useEffect(() => {
      if (!editing) return
      const onKey = event => {
        if (event.key !== 'Escape') return
        event.stopPropagation()
        cancelOrderEdit()
      }
      document.addEventListener('keydown', onKey, true)
      window.addEventListener('pointerup', endDrag)
      window.addEventListener('pointercancel', endDrag)
      return () => {
        document.removeEventListener('keydown', onKey, true)
        window.removeEventListener('pointerup', endDrag)
        window.removeEventListener('pointercancel', endDrag)
      }
    }, [editing, cancelOrderEdit, endDrag])
    React.useLayoutEffect(() => {
      if (!searching) return
      const panel = panelRef.current
      const row = breadthRef.current
      if (!panel || !row) return
      setPopTop(row.getBoundingClientRect().bottom - panel.getBoundingClientRect().top + 4)
    }, [searching, Boolean(groupDraft), Boolean(confirm), groups.length])
    const updateStripEdges = React.useCallback(() => {
      const node = stripRef.current
      if (!node) return
      const left = node.scrollLeft > 1
      const right = node.scrollLeft + node.clientWidth < node.scrollWidth - 1
      setStripEdges(current => (current.left === left && current.right === right ? current : { left, right }))
    }, [])

    const scrollStrip = React.useCallback(direction => {
      stripRef.current?.scrollBy({ left: direction * 96, behavior: 'smooth' })
    }, [])

    React.useLayoutEffect(() => { updateStripEdges() })
    React.useEffect(() => {
      const node = stripRef.current
      if (!node || typeof ResizeObserver === 'undefined') return
      const observer = new ResizeObserver(updateStripEdges)
      observer.observe(node)
      return () => observer.disconnect()
    }, [updateStripEdges])
    React.useEffect(() => {
      stripRef.current?.querySelector('[data-active]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }, [activeGroup.id])
    const openRowMenu = React.useCallback((row, event) => {
      setRowMenu({ rowId: row.id, x: event.clientX, y: event.clientY, trigger: event.currentTarget })
    }, [])

    const openRowMenuAt = React.useCallback((row, element) => {
      if (rowMenu?.rowId === row.id) {
        setRowMenu(null)
        return
      }
      const box = element?.getBoundingClientRect?.()
      setRowMenu({
        rowId: row.id,
        x: box ? Math.max(6, box.right - 168) : window.innerWidth - 180,
        y: box ? box.bottom + 4 : 160,
        trigger: element ?? null,
      })
    }, [rowMenu])

    const closeRowMenu = React.useCallback(reason => {
      const trigger = rowMenu?.trigger
      setRowMenu(null)
      if (reason !== 'outside' && trigger?.isConnected) {
        requestAnimationFrame(() => trigger.focus({ preventScroll: true }))
      }
    }, [rowMenu])

    React.useEffect(() => { setRowMenu(null) }, [showSettings, searching])

    return h('section', { className: 'sw-panel', 'data-stock-watch': '', 'data-batch': batching || undefined, 'data-up-color': prefs.settings.upColor, 'aria-label': t('panel.label'), ref: panelRef },
      h('style', null, stylesheet),
      showSettings
        ? h('div', { className: 'sw-settings-scroll' }, h(SettingsView, { prefs, cached, stats, store, onDone: () => setShowSettings(false), onConfirmGroup: id => setConfirm({ type: 'group', id }) }))
        : h(React.Fragment, null,
          batching
            ? h('div', { className: 'sw-toolbar sw-toolbar-batch' },
              h('button', { type: 'button', className: 'sw-text sw-batch-cancel', onClick: stopBatch }, '‹ ' + t('action.cancel')),
              h('span', { className: 'sw-batch-title' }, t('batch.title')),
              h('span', { className: 'sw-batch-count' }, t('batch.count', { count: batchPicked.size })),
              h('div', { className: 'sw-spacer' }),
              h('button', { type: 'button', className: 'sw-text', onClick: toggleBatchAll }, allBatchPicked ? t('batch.none') : t('batch.all')))
            : h('div', { className: 'sw-toolbar' + (searching ? ' sw-toolbar-search' : '') },
            h('div', {
              className: 'sw-search-box', 'data-open': (searching && !searchClosing) || undefined,
              onTransitionEnd: event => {
                if (searchClosing && event.target === event.currentTarget && event.propertyName === 'max-width') finishCloseSearch()
              },
            },
              h(IconButton, {
                name: 'search', label: t('action.search'),
                onClick: () => {
                  if (searching) { if (searchClosing) setSearchClosing(false); queryRef.current?.focus({ preventScroll: true }) }
                  else { setShowSettings(false); setSearchClosing(false); setSearching(true) }
                },
              }),
              searching && h('input', {
                type: 'search', className: 'sw-search-field', 'data-search-field': '',
                autoComplete: 'off', maxLength: 48, placeholder: t('search.placeholder'), 'aria-label': t('search.label'),
                value: query, ref: queryRef,
                onChange: event => setQuery(event.target.value),
                onKeyDown: event => {
                  if (event.key === 'Escape') { event.stopPropagation(); closeSearch() }
                  else if (event.key === 'Enter') {
                    event.preventDefault()
                    const first = [...candidates.values()].find(row => !watched.has(row.id))
                    if (first) add(first)
                  }
                },
              }),
              searching && h(IconButton, { name: 'close', label: t('action.closeSearch'), onClick: closeSearch })),
            !searching && h('div', { className: 'sw-spacer' }),
            !searching && h(IconButton, { name: 'sort', label: t('sort.label'), active: sort !== 'manual' || editing, 'aria-expanded': Boolean(sortMenu), onClick: event => { if (sortMenu) setSortMenu(null); else openSortMenu(event.currentTarget) } }),
            !searching && h(IconButton, { name: 'refresh', label: t('action.refresh'), disabled: loading || !rows.length, onClick: () => void refresh() }),
            !searching && h(IconButton, { name: 'settings', label: t('action.settings'), active: showSettings, 'aria-expanded': showSettings, onClick: () => { setSearching(false); setShowSettings(!showSettings) } })),
          h('div', { className: 'sw-group-wrap' },
            stripEdges.left && h('button', {
              type: 'button', className: 'sw-strip-arrow sw-strip-left',
              'aria-label': t('group.scrollBack'), onClick: () => scrollStrip(-1),
            }, '‹'),
            h('div', { className: 'sw-group-tabs', ref: stripRef, onScroll: updateStripEdges },
              groups.map(group => h('button', {
                key: group.id, type: 'button', className: 'sw-group-pill',
                'data-active': group.id === activeGroup.id || undefined,
                title: t('group.count', { name: groupName(group), count: group.ids.length }),
                onClick: () => switchGroup(group.id),
                onContextMenu: event => { event.preventDefault(); setGroupMenu({ id: group.id, x: event.clientX, y: event.clientY }) },
              }, h('span', null, groupName(group)), h('small', null, group.ids.length)))),
            stripEdges.right && h('button', {
              type: 'button', className: 'sw-strip-arrow sw-strip-right',
              'aria-label': t('group.scrollForward'), onClick: () => scrollStrip(1),
            }, '›'),
            h('button', {
              type: 'button', className: 'sw-group-add',
              title: t('group.new'), 'aria-label': t('group.new'), onClick: () => startCreate(),
            }, icon('plus')),
            h('button', {
              type: 'button', className: 'sw-group-more',
              title: t('group.manage'), 'aria-label': t('group.manage'), 'aria-haspopup': 'menu', 'aria-expanded': Boolean(groupMenu),
              onClick: event => {
                if (groupMenu) { setGroupMenu(null); return }
                const box = event.currentTarget.getBoundingClientRect()
                setGroupMenu({ id: activeGroup.id, x: Math.max(6, box.right - 168), y: box.bottom + 4, anchor: event.currentTarget })
              },
            }, '⋯')),
          h('div', { className: 'sw-breadth-row', ref: breadthRef },
            h('div', {
              className: 'sw-breadth', role: 'img',
              'aria-label': t('summary.label', breadth), title: t('summary.label', breadth),
            },
              breadth.up + breadth.down + breadth.flat === 0
                ? h('span', { 'data-side': 'empty', style: { flexGrow: 1 } })
                : [
                  breadth.up > 0 && h('span', { key: 'up', 'data-side': 'up', style: { flexGrow: breadth.up } }),
                  breadth.down > 0 && h('span', { key: 'down', 'data-side': 'down', style: { flexGrow: breadth.down } }),
                  breadth.flat > 0 && h('span', { key: 'flat', 'data-side': 'flat', style: { flexGrow: breadth.flat } }),
                ].filter(Boolean)),
            h('span', { className: 'sw-breadth-counts', 'aria-live': 'polite' },
              h('span', { 'data-side': 'up' }, t('summary.up', { count: breadth.up })),
              ' · ',
              h('span', { 'data-side': 'down' }, t('summary.down', { count: breadth.down })),
              breadth.flat > 0 ? ' · ' : null,
              breadth.flat > 0 ? h('span', { 'data-side': 'flat' }, t('summary.flat', { count: breadth.flat })) : null)),
          groupDraft && h('div', { className: 'sw-group-edit-row' },
            groupInput(),
            h('button', { type: 'button', className: 'sw-group-ok', onClick: () => commitGroupDraft() }, t('action.confirm')),
            h('button', { type: 'button', className: 'sw-text', onClick: () => setGroupDraft(null) }, t('action.cancel'))),

          searching && !searchClosing && h('div', {
            className: 'sw-search-pop', role: 'dialog', 'aria-label': t('search.label'), ref: searchRef,
              style: { top: (popTop ?? 92) + 'px' },
          },
          h('p', { className: 'sw-search-hint' }, t('group.addTo', { name: groupName(activeGroup) })),
          waiting && h('p', { className: 'sw-message', role: 'status' }, t('search.waiting')),
          !waiting && resultForQuery.issue && trimmedQuery && h('p', { className: 'sw-message' }, t('search.failed', { reason: reasonText(resultForQuery.issue) })),
          !waiting && !resultForQuery.issue && !candidates.size && trimmedQuery && h('p', { className: 'sw-message' }, t('search.empty')),
          candidates.size > 0 && h('ul', { className: 'sw-results' }, [...candidates.values()].map(row =>
            h('li', { key: row.id }, h('button', { type: 'button', onClick: () => add(row), disabled: watched.has(row.id) },
              h('span', null, row.name || row.id), h('small', null, watched.has(row.id) ? t('search.added') : row.id), icon('plus'))))),
          !trimmedQuery && h('div', { className: 'sw-recent' },
            h('div', { className: 'sw-recent-head' },
              h('span', null, t('search.recent')),
              recents.length > 0 && h('button', {
                type: 'button', className: 'sw-text', onClick: () => store.clearRecents(),
              }, t('action.clear'))),
            recents.length > 0
              ? h('ul', { className: 'sw-recent-list' }, recents.map(item => {
                const watchedItem = watched.has(item.id)
                return h('li', { key: item.id }, h('button', {
                  type: 'button', className: 'sw-recent-row',
                  onClick: () => { if (watchedItem) openRecent(item.id); else add(item) },
                },
                h('span', { className: 'sw-recent-name' }, item.name || item.id),
                h('small', null, item.id),
                watchedItem ? h('small', { className: 'sw-recent-tag' }, t('search.added')) : icon('plus')))
              }))
              : h('p', { className: 'sw-message' }, t('search.recentEmpty')))),
          rows.length > 0 && h('div', { className: 'sw-columns' },
            h('button', {
              type: 'button', className: 'sw-col', disabled: editing || undefined,
              'data-active': sort === 'name' || sort === 'nameDesc' || undefined,
              title: sort === 'name' ? t('sort.byNameDesc') : t('sort.byName'),
              onClick: () => setSort(sort === 'name' ? 'nameDesc' : 'name'),
            }, t('columns.name'),
              sort === 'name' ? h('span', { className: 'sw-col-caret' }, '↑')
                : sort === 'nameDesc' ? h('span', { className: 'sw-col-caret' }, '↓') : null),
            h('span', null, t('columns.price')),
            h('button', {
              type: 'button', className: 'sw-col sw-col-end', disabled: editing || undefined,
              'data-active': sort === 'rise' || sort === 'fall' || undefined,
              title: sort === 'rise' ? t('sort.byFall') : t('sort.byRise'),
              onClick: () => setSort(sort === 'rise' ? 'fall' : 'rise'),
            }, t('columns.change'),
              sort === 'rise' ? h('span', { className: 'sw-col-caret' }, '▾')
                : sort === 'fall' ? h('span', { className: 'sw-col-caret' }, '▴') : null)),
          h('div', {
            className: 'sw-list-wrap', ref: listRef,
            onPointerMove: editing ? moveDrag : undefined,
            onPointerUp: editing ? endDrag : undefined,
            onPointerCancel: editing ? endDrag : undefined,
            onScroll: () => {
              if (rowMenu) setRowMenu(null)
              if (listRef.current) scrollByGroup.current.set(activeGroup.id, listRef.current.scrollTop)
            },
          },
            displayRows.length > 0
              ? h('ul', { className: 'sw-list', 'aria-label': t('list.label') }, displayRows.map(row => h(QuoteRow, {
                key: row.id, row, quote: cached[row.id],
                status: quoteStatus(row, cached[row.id], live[row.id], lastChecked ?? Date.now(), prefs.settings.interval),
                selected: !editing && row.id === selected,
                pinned: row.id === prefs.pinned,
                editing, locked: row.id === prefs.pinned, dragging: dragId === row.id, onDragDown: startDrag,
                detailId: 'sw-detail-' + row.id,
                menuOpen: rowMenu?.rowId === row.id,
                onSelect: id => { setSelected(id); setDetailClosing(false); setConfirm(null) },
                onContext: openRowMenu,
                onMore: openRowMenuAt,
                batching, picked: batchPicked.has(row.id), onPick: toggleBatchPick,
                localeVersion,
              })))
              : h('div', { className: 'sw-empty' },
                h('span', { className: 'sw-empty-icon' }, icon('chart')),
                h('h3', null, t('empty.title')),
                h('p', null, activeGroup.id === DEFAULT_GROUP ? t('empty.body') : t('group.empty')),
                h('div', { className: 'sw-seeds' }, SEEDS.map(row => h('button', {
                  key: row.id, className: 'sw-pick', type: 'button', onClick: () => add(row),
                }, h('span', null, row.name), icon('plus')))))),
          batching
            ? h('div', { className: 'sw-foot sw-foot-batch', role: 'status' },
              h('span', null, t('batch.tip')),
              h('button', { type: 'button', className: 'sw-group-ok sw-batch-delete', disabled: !batchPicked.size, onClick: () => setConfirm({ type: 'batch' }) }, t('batch.delete')))
            : editing
            ? h('div', { className: 'sw-foot sw-foot-edit', role: 'status' },
              h('span', null, t('order.editing')),
              h('div', { className: 'sw-foot-actions' },
                h('button', { type: 'button', className: 'sw-text', onClick: cancelOrderEdit }, t('action.cancel')),
                h('button', { type: 'button', className: 'sw-group-ok', onClick: saveOrderEdit }, t('action.save'))))
            : h('div', { className: 'sw-foot', role: 'status', 'data-tone': footerTone },
              h('span', { className: hint ? 'sw-foot-hint' : undefined }, hint ?? t('foot.count', { count: rows.length })),
              h('span', { title: failure?.detail || error || undefined },
                loading ? t('foot.loading')
                  : issue ? sourceName(issue.provider) + ' · ' + reasonText(issue.code)
                    : error || t('foot.checked', { time: lastChecked ? displayClockSeconds(lastChecked) : '—' }))),
          !editing && selectedRow && h(Detail, {
            row: selectedRow, quote: cached[selectedRow.id],
            pinned: selectedRow.id === prefs.pinned,
            position: position.get(selectedRow.id), length: activeGroup.ids.length,
            tickerIndex: prefs.ticker.indexOf(selectedRow.id), tickerLength: prefs.ticker.length,
            groupCount: groups.length,
            memberships: membershipsOf(selectedRow.id),
            onTicker: prefs.ticker.includes(selectedRow.id),
                        store, localeVersion, closing: detailClosing, onClosed: finishCloseDetail,
            onClose: requestCloseDetail,
            onRequestRemove: scope => setConfirm({ type: 'remove', id: selectedRow.id, scope }),
            onMoveTo: (x, y) => openMoveMenu(selectedRow.id, x, y),
          }),
          rowMenu && (() => {
            const row = rows.find(item => item.id === rowMenu.rowId)
            if (!row) return null
            return h(Menu, {
              x: rowMenu.x, y: rowMenu.y, anchor: rowMenu.trigger,
              items: rowActions({
                row, pinned: row.id === prefs.pinned,
                position: position.get(row.id), length: activeGroup.ids.length,
                tickerIndex: prefs.ticker.indexOf(row.id), tickerLength: prefs.ticker.length,
                onTicker: prefs.ticker.includes(row.id),
                groupCount: groups.length,
                memberships: membershipsOf(row.id),
                store,
                onRemove: () => setConfirm({ type: 'remove', id: row.id, scope: 'group' }),
                onRemoveAll: () => setConfirm({ type: 'remove', id: row.id, scope: 'all' }),
                onMoveTo: () => openMoveMenu(row.id, rowMenu.x, rowMenu.y),
              }),
              onClose: closeRowMenu,
            })
          })(),
          groupMenu && (() => {
            const group = groups.find(item => item.id === groupMenu.id)
            if (!group) return null
            const index = groups.findIndex(item => item.id === group.id)
            return h(Menu, {
              x: groupMenu.x, y: groupMenu.y,
              items: [
                { key: 'rename', label: t('group.rename'), onSelect: () => startRename(group) },
                { key: 'left', label: t('group.moveLeft'), disabled: group.id === DEFAULT_GROUP || index <= 1, onSelect: () => store.moveGroup(group.id, -1) },
                { key: 'right', label: t('group.moveRight'), disabled: group.id === DEFAULT_GROUP || index >= groups.length - 1, onSelect: () => store.moveGroup(group.id, 1) },
                { key: 'batch', label: t('batch.enter'), disabled: group.ids.length === 0, onSelect: () => { if (group.id !== activeGroup.id) switchGroup(group.id); startBatch() } },
                { key: 'sep', separator: true },
                { key: 'delete', label: t('group.delete'), danger: true, disabled: group.id === DEFAULT_GROUP, onSelect: () => setConfirm({ type: 'group', id: group.id }) },
              ],
              anchor: groupMenu.anchor ?? null,
              onClose: () => setGroupMenu(null),
            })
          })(),
          sortMenu && h(SortMenu, {
            x: sortMenu.x, y: sortMenu.y, anchor: sortMenu.anchor ?? null, sort, editing, canEdit: activeGroup.ids.length >= 2,
            onSelect: value => {
              if (value !== 'manual') { setSort(value); return }
              const action = manualSortAction(sort, editing)
              if (action === 'cancel') cancelOrderEdit()
              else if (action === 'edit') beginOrderEdit()
              else { setSort('manual'); showHint(t('order.editHint')) }
            },
            onSave: saveCustomOrder,
            onClose: () => setSortMenu(null),
          }),          moveMenu && (() => {
            const stockId = moveMenu.stockId
            if (!rowsById.has(stockId)) return null
            const current = groups.find(group => group.ids.includes(stockId))
            const items = groups.map(group => ({
              key: group.id,
              label: groupName(group) + (group.id === current?.id ? ' ✓' : ''),
              disabled: group.id === current?.id,
              onSelect: () => store.moveToGroup(stockId, group.id),
            }))
            items.push({ key: 'sep', separator: true })
            items.push({ key: 'new', label: t('group.moveToNew'), onSelect: () => startCreate(stockId) })
            return h(Menu, { x: moveMenu.x, y: moveMenu.y, items, onClose: () => setMoveMenu(null) })
          })()), confirmView && h(ConfirmBar, { view: confirmView, onCancel: cancelConfirm }), undo && h('div', { key: undo.key, className: 'sw-undo', role: 'status' }, h('span', { className: 'sw-undo-text' }, undo.message), h('button', { type: 'button', className: 'sw-undo-action', onClick: undoDelete }, t('undo.action')), h('span', { className: 'sw-undo-progress', 'aria-hidden': true })))
  }
}