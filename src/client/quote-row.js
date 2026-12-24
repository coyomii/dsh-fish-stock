import React from 'react'
import { direction, displayPct, displayValue } from '../shared/model.js'
import { h, icon, StatusBadge, useFlash } from './ui.js'
import { priceText } from './format.js'
import { t } from './strings.js'
import { sameSession } from './view.js'

export const QuoteRow = React.memo(function QuoteRow({ row, quote, status, selected, pinned, editing, locked, dragging, detailId, menuOpen, batching, picked, onSelect, onContext, onMore, onDragDown, onPick, localeVersion }) {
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
    onClick: event => { if (editing || batching) return; onSelect(row.id, event.currentTarget) },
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
