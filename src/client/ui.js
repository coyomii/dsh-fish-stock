import React from 'react'
import { statusKind, statusText, shouldFlash } from './view.js'

export const h = React.createElement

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

export function IconButton({ name, label, active, ...props }) {
  return h('button', { ...props, type: 'button', className: 'sw-icon-button', title: label, 'aria-label': label, 'data-on': active || undefined }, icon(name))
}

export function StatusBadge({ token }) {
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
      const timer = setTimeout(() => setFlash(false), 650)
      return () => clearTimeout(timer)
    }
    previous.current = value
  }, [value])
  return flash
}
