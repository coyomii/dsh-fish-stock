import React from 'react'
import { compactCount, displayValue } from '../shared/model.js'
import { h, icon } from './ui.js'
import { Menu, rowActions } from './menus.js'
import { currency, fullTime, priceText, sourceName } from './format.js'
import { t } from './strings.js'
import { quoteTimeLabel } from './view.js'

/** Bottom sheet: the selected stock's facts, pinned in place under the list. */
export function Detail({
  row, quote, pinned, position, length, tickerIndex, tickerLength, groupCount, memberships,
  onTicker, store, onClose, onRequestRemove, onMoveTo, localeVersion, closing, onClosed, heroActive,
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
    if (!el || heroActive || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return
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
