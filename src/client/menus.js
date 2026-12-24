import React from 'react'
import { createPortal } from 'react-dom'
import { h } from './ui.js'
import { t } from './strings.js'

/** Context menu shared by a row's right-click and the detail's more button. */
export function Menu({ x, y, items, onClose, anchor }) {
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
 * Sort picker: one row per dimension, with ↓/↑ arrows that pick the direction
 * directly. `anchor` is the trigger button, so clicking it again closes the
 * menu instead of the outside handler swallowing the pointerdown and the click
 * reopening it.
 */
export function SortMenu({ x, y, anchor, sort, editing, canEdit, onSelect, onSave, onClose }) {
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

/**
 * Actions shared by a row's context menu and the sheet's more menu: pin the row,
 * reorder the list, reorder the pinned ticker (only when pinned) and remove.
 */
export function rowActions({ row, pinned, position, length, tickerIndex, tickerLength, onTicker, groupCount, memberships, store, onRemove, onRemoveAll, onMoveTo }) {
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
