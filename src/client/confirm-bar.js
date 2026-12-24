import React from 'react'
import { h } from './ui.js'
import { t } from './strings.js'

/** Single bottom confirmation bar used by every destructive action. */
export function ConfirmBar({ view, onCancel }) {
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
