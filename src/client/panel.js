import React from 'react'
import { direction, displayPct, displayTime, displayValue, INTERVALS, SEEDS, symbol } from '../shared/model.js'
import { fullClock } from '../shared/time.js'
import { strings, t } from './strings.js'
import { quoteStatus, sameSession, shouldFlash, statusKind, statusText } from './view.js'
import stylesheet from './panel.css'

export { quoteStatus, statusText } from './view.js'

const h = React.createElement
export const fullTime = fullClock
const currency = id => id.startsWith('HK.') ? 'HKD' : 'CNY'
const priceText = value => displayValue(value, { decimals: Number.isFinite(value) && Math.round(value * 100) !== value * 100 && Math.abs(value * 100 - Math.round(value * 100)) > 1e-6 ? 3 : 2 })
const icons = {
  chart: 'M3 3v14h14M6 13l4-4 3 2 5-6m-3 0h3v3',
  plus: 'M10 4v12M4 10h12',
  refresh: 'M16.9 8a7.1 7.1 0 1 0 .1 4M17 3v5h-5',
  settings: 'M4 5h12M4 10h12M4 15h12M7 3v4m6 1v4m-5 1v4',
  search: 'M15.5 15.5l3 3M16 9a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z',
  pin: 'M7 3h6m-1 0v5l3 3v2H5v-2l3-3V3m2 10v4',
  up: 'm5 12 5-5 5 5',
  down: 'm5 8 5 5 5-5',
  close: 'm5 5 10 10M15 5 5 15',
  list: 'M5 5h11M5 10h11M5 15h11M2 5h.1M2 10h.1M2 15h.1',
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
  return h('span', { className: 'sw-status', 'data-kind': statusKind(token) },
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

function Label({ children }) { return h('span', { className: 'sw-tag' }, children) }

const QuoteRow = React.memo(function QuoteRow(
  { row, quote, status, position, length, pinned, onTicker, reveal, store, localeVersion },
) {
  const [confirm, setConfirm] = React.useState(false)
  const [expanded, setExpanded] = React.useState(false)
  const trigger = React.useRef(null)
  const flash = useFlash(quote?.last)
  const currentSession = quote ? sameSession(quote.quoteAt, Date.now()) : false
  const pctText = currentSession ? displayPct(quote?.changePct) : '—'
  const amountText = currentSession ? displayValue(quote?.change, { sign: true }) : '—'
  const previousSession = quote && !currentSession
    ? t('row.previousSession', { pct: displayPct(quote.changePct) })
    : undefined
  React.useEffect(() => {
    if (reveal === undefined) return
    setExpanded(true)
    trigger.current?.scrollIntoView({ block: 'nearest' })
    trigger.current?.focus({ preventScroll: true })
  }, [reveal])
  return h('li', { className: 'sw-row', 'data-symbol': row.id, 'data-flash': flash || undefined },
    h('button', { className: 'sw-quote', ref: trigger, type: 'button', 'aria-expanded': expanded, onClick: () => setExpanded(!expanded) },
      h('span', { className: 'sw-identity' },
        h('span', { className: 'sw-name' }, quote?.name || row.name || row.id),
        h('span', { className: 'sw-code' }, row.market + ' ' + row.code,
          pinned && h('span', { className: 'sw-pin-indicator', title: t('row.pinned') }, icon('pin')))),
      h('span', { className: 'sw-price' }, priceText(quote?.last)),
      h('span', { className: 'sw-move', 'data-side': direction(currentSession ? quote?.changePct : null), title: previousSession },
        h('span', { className: 'sw-move-pct' }, pctText),
        h('span', { className: 'sw-move-amount' }, amountText))),
    (status || expanded) && h('div', { className: 'sw-row-meta' },
      h(StatusBadge, { token: status }),
      quote?.quoteAt && h('span', { title: t('row.timeTitle', { time: fullTime(quote.quoteAt) }) }, displayTime(quote.quoteAt))),
    expanded && h('div', { className: 'sw-details' },
      h('dl', null,
        [t('row.prevClose'), priceText(quote?.previousClose), t('row.open'), priceText(quote?.open),
          t('row.change'), displayValue(quote?.change, { sign: true }), t('row.currency'), currency(row.id)]
          .map((value, i) => h(i % 2 ? 'dd' : 'dt', { key: i }, value))),
      h('div', { className: 'sw-detail-time' }, t('row.quote', { time: fullTime(quote?.quoteAt) }) + (quote ? ' · ' + sourceName(quote.provider) : '')),
      quote && h('div', { className: 'sw-detail-time' }, t('row.fetched', { time: fullTime(quote.fetchedAt) })),
      confirm
        ? h('div', { className: 'sw-row-tools' }, h('span', null, t('row.confirm')),
          h('button', { type: 'button', className: 'sw-text', onClick: () => setConfirm(false) }, t('action.cancel')),
          h('button', { type: 'button', className: 'sw-text sw-danger', onClick: () => store.remove(row.id) }, t('action.remove')))
        : h('div', { className: 'sw-row-tools' },
          h('button', { type: 'button', className: 'sw-text sw-fix-ticker', 'aria-pressed': onTicker, onClick: () => store.toggleTicker(row.id) },
            onTicker ? t('action.tickerOn') : t('action.tickerOff')),
          h(IconButton, { name: 'pin', active: pinned, label: pinned ? t('action.unpin') : t('action.pin'), onClick: () => store.pin(row.id), 'aria-pressed': pinned }),
          h(IconButton, { name: 'up', label: t('action.moveUp'), disabled: position <= 0, onClick: () => store.move(row.id, -1) }),
          h(IconButton, { name: 'down', label: t('action.moveDown'), disabled: position >= length - 1, onClick: () => store.move(row.id, 1) }),
          h('button', { className: 'sw-text sw-danger', type: 'button', onClick: () => setConfirm(true) }, t('action.remove')))))
}, (previous, next) => previous.quote === next.quote
  && previous.status === next.status
  && previous.position === next.position
  && previous.length === next.length
  && previous.pinned === next.pinned
  && previous.onTicker === next.onTicker
  && previous.reveal === next.reveal
  && previous.row === next.row
  && previous.localeVersion === next.localeVersion)

function TickerSettings({ prefs, cached, store }) {
  const rows = new Map(prefs.rows.map(row => [row.id, row]))
  return h('div', { className: 'sw-ticker-settings' },
    h('h3', null, t('ticker.section')),
    prefs.ticker.length ? h('ol', null, prefs.ticker.map((id, index) => {
      const name = cached[id]?.name || rows.get(id)?.name || id
      return h('li', { key: id },
        h('span', null, name),
        h(IconButton, { name: 'up', label: t('action.moveUpNamed', { name }), disabled: index === 0, onClick: () => store.moveTicker(id, -1) }),
        h(IconButton, { name: 'down', label: t('action.moveDownNamed', { name }), disabled: index === prefs.ticker.length - 1, onClick: () => store.moveTicker(id, 1) }),
        h(IconButton, { name: 'close', label: t('menu.unpin') + ' ' + name, onClick: () => store.toggleTicker(id) }))
    })) : h('p', null, t('ticker.empty')))
}

function SettingsView({ prefs, cached, stats, store, onDone }) {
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
    h('div', { className: 'sw-view-head' },
      h('h3', null, t('settings.title')),
      h('button', { type: 'button', className: 'sw-text', onClick: onDone }, t('settings.done'))),
    h('label', null, t('settings.interval'), h('select', { value: prefs.settings.interval, onChange: e => store.configure({ interval: Number(e.target.value) }) },
      INTERVALS.map(value => h('option', { key: value, value }, t('settings.interval.option', { seconds: value }))))),
    h('label', null, t('settings.upColor'), h('select', { value: prefs.settings.upColor, onChange: e => store.configure({ upColor: e.target.value }) },
      h('option', { value: 'red' }, t('settings.upColor.red')), h('option', { value: 'green' }, t('settings.upColor.green')))),
    h(TickerSettings, { prefs, cached, store }),
    h('div', { className: 'sw-ticker-settings' },
      h('h3', null, t('settings.data')),
      h('div', { className: 'sw-row-tools' },
        h('button', { type: 'button', className: 'sw-text', onClick: copyAll }, copied ? t('settings.copied') : t('settings.export'))),
      h('textarea', {
        className: 'sw-import', rows: 3, value: draft, placeholder: t('settings.importPlaceholder'),
        'aria-label': t('settings.import'), onChange: e => setDraft(e.target.value),
      }),
      h('div', { className: 'sw-row-tools' },
        h('button', { type: 'button', className: 'sw-text', disabled: !draft.trim(), onClick: runImport }, t('settings.importRun'))),
      transfer && h('p', { className: 'sw-message', role: 'status' },
        transfer.invalid ? t('settings.importInvalid')
          : transfer.fallback ? t('settings.exportFallback')
            : transfer.added === 0 && !transfer.skipped ? t('settings.importEmpty')
              : t('settings.importResult', { added: transfer.added ?? 0, skipped: transfer.skipped ?? 0 }))),
    h('div', { className: 'sw-ticker-settings' },
      h('h3', null, t('settings.stats')),
      h('p', null, t('settings.statsValue', { opened: stats.opened, refreshes: stats.refreshes, failures: stats.failures }))),
    h('p', { className: 'sw-settings-note' }, t('settings.source')),
    h('p', { className: 'sw-settings-note' }, t('settings.disclaimer')))
}

export function createPanel({ store, api, refresh, watchPanel }) {
  return function Panel({ useTabInfo }) {
    const { tab } = useTabInfo()
    const state = React.useSyncExternalStore(store.subscribe, store.get)
    const localeVersion = React.useSyncExternalStore(strings.subscribe, strings.version)
    const [searching, setSearching] = React.useState(false)
    const [showSettings, setShowSettings] = React.useState(false)
    const [query, setQuery] = React.useState('')
    const [lookup, setLookup] = React.useState({ key: '', matches: [], issue: null })
    const [finding, setFinding] = React.useState(false)
    const [sort, setSort] = React.useState('manual')
    const queryRef = React.useRef(null)
    const { prefs, cached, live, issues, loading, lastChecked, error, stats } = state

    React.useEffect(() => {
      if (tab.visible) return watchPanel()
    }, [tab.visible])
    React.useEffect(() => {
      if (searching) queryRef.current?.focus()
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
    const watched = new Set(prefs.rows.map(row => row.id))
    const position = new Map(prefs.rows.map((row, i) => [row.id, i]))
    const rows = [...prefs.rows].sort((a, b) => {
      const pinned = Number(b.id === prefs.pinned) - Number(a.id === prefs.pinned)
      if (pinned || sort === 'manual') return pinned
      const aPct = cached[a.id]?.changePct
      const bPct = cached[b.id]?.changePct
      if (aPct == null || bPct == null) return Number(aPct == null) - Number(bPct == null)
      return sort === 'rise' ? bPct - aPct : aPct - bPct
    })

    function add(row) {
      if (store.add(row)) {
        setQuery('')
        setSearching(false)
        void refresh()
      }
    }

    return h('section', { className: 'sw-panel', 'data-stock-watch': '', 'data-up-color': prefs.settings.upColor, 'aria-label': t('panel.label') },
      h('style', null, stylesheet),
      h('div', { className: 'sw-heading' },
        h('div', null, h('h2', null, t('panel.title')),
          h('p', { className: 'sw-subtitle', title: lastChecked ? t('row.timeTitle', { time: fullTime(lastChecked) }) : undefined },
            lastChecked ? t('panel.subtitle.checked', { time: displayTime(lastChecked) }) : t('panel.subtitle.markets'))),
        h('div', { className: 'sw-actions' },
          h(IconButton, { name: 'plus', label: t('action.add'), active: searching, 'aria-expanded': searching, onClick: () => { setShowSettings(false); setSearching(!searching) } }),
          h(IconButton, { name: 'refresh', label: t('action.refresh'), disabled: loading || !rows.length, onClick: () => void refresh() }),
          h(IconButton, { name: 'settings', label: t('action.settings'), active: showSettings, 'aria-expanded': showSettings, onClick: () => { setSearching(false); setShowSettings(!showSettings) } }))),
      error && h('p', { className: 'sw-alert', role: 'alert' }, error),
      showSettings
        ? h(SettingsView, { prefs, cached, stats, store, onDone: () => setShowSettings(false) })
        : h(React.Fragment, null,
          searching && h('div', { className: 'sw-card' },
            h('form', { className: 'sw-search', role: 'search', onSubmit: e => { e.preventDefault(); const first = [...candidates.values()].find(row => !watched.has(row.id)); if (first) add(first) } },
              icon('search'),
              h('input', { autoComplete: 'off', maxLength: 48, placeholder: t('search.placeholder'), 'aria-label': t('search.label'), value: query, ref: queryRef,
                onChange: e => setQuery(e.target.value),
                onKeyDown: e => { if (e.key === 'Escape') { e.stopPropagation(); setSearching(false) } } }),
              h(IconButton, { name: 'close', label: t('action.closeSearch'), onClick: () => setSearching(false) })),
            waiting && h('p', { className: 'sw-message', role: 'status' }, t('search.waiting')),
            !waiting && resultForQuery.issue && trimmedQuery && h('p', { className: 'sw-message' }, t('search.failed', { reason: reasonText(resultForQuery.issue) })),
            !waiting && !resultForQuery.issue && !candidates.size && h('p', { className: 'sw-message' },
              query.trim() ? t('search.empty') : t('search.emptyHint')),
            candidates.size > 0 && h('ul', { className: 'sw-results' }, [...candidates.values()].map(row =>
              h('li', { key: row.id }, h('button', { type: 'button', onClick: () => add(row), disabled: watched.has(row.id) },
                h('span', null, row.name || row.id), h('small', null, watched.has(row.id) ? t('search.added') : row.id), icon('plus')))))),
          issues.length > 0 && h('div', {
            className: 'sw-alert', role: 'status',
            title: issues.map(issue => issue.detail).filter(Boolean).join('\n') || undefined,
          },
            issues.map(issue => sourceName(issue.provider) + ' · ' + reasonText(issue.code)).join(' · ')),
          rows.length > 0 ? h(React.Fragment, null,
            h('div', { className: 'sw-columns' }, h('label', null, h('span', { className: 'sw-sr' }, t('sort.label')),
              h('select', { value: sort, onChange: e => setSort(e.target.value) },
                h('option', { value: 'manual' }, t('sort.manual')), h('option', { value: 'rise' }, t('sort.rise')), h('option', { value: 'fall' }, t('sort.fall')))),
            h('span', null, t('columns.price')), h('span', null, t('columns.change'))),
            h('ul', { className: 'sw-list', 'aria-label': t('list.label') }, rows.map(row => h(QuoteRow, {
              key: row.id, row, quote: cached[row.id], status: quoteStatus(row, cached[row.id], live[row.id], lastChecked ?? Date.now(), prefs.settings.interval),
              position: position.get(row.id), length: rows.length, pinned: row.id === prefs.pinned,
              onTicker: prefs.ticker.includes(row.id),
              reveal: tab.visible && tab.navigation?.params?.symbol === row.id ? tab.navigation.revision : undefined,
              store, localeVersion,
            }))),
            h('div', { className: 'sw-foot' }, loading ? t('foot.loading') : t('foot.count', { count: rows.length })))
            : h('div', { className: 'sw-empty' },
              h('span', { className: 'sw-empty-icon' }, icon('chart')),
              h('h3', null, t('empty.title')),
              h('p', null, t('empty.body')),
              h('div', { className: 'sw-seeds' }, SEEDS.map(row => h('button', {
                key: row.id, className: 'sw-pick', type: 'button', onClick: () => add(row),
              }, h('span', null, row.name), icon('plus')))))))
  }
}
