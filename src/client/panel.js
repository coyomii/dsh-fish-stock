import React from 'react'
import { direction, displayPct, displayTime, displayValue, INTERVALS, SEEDS, symbol } from '../shared/model.js'
import { marketWindow } from '../host/market-clock.js'
import stylesheet from './panel.css'

const h = React.createElement
const dateTime = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
})
export const fullTime = ms => Number.isFinite(ms) ? dateTime.format(new Date(ms)) : '未知'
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

const sources = { sina: '新浪', tencent: '腾讯', host: '行情服务' }
const reasons = {
  rate: '请求受限', timeout: '请求超时', format: '数据格式异常', network: '连接失败',
  unavailable: '暂时不可用', http: '暂时不可用', busy: '查询繁忙',
}

export function quoteStatus(row, quote, state, changedAt, interval) {
  if (state === 'halted') return '停牌'
  if (state === 'provider-error') return quote ? '缓存' : '源异常'
  if (state === 'no-quote') return quote ? '缓存' : '暂无成交'
  if (!quote) return '待报价'
  if (!state) return '缓存'
  const windowState = marketWindow(row.market, changedAt)
  if (windowState === 'weekend' || windowState === 'outside') return '非交易时段'
  if (windowState === 'break') return '午间休市'
  if (quote.quoteAt == null) return '时间未知'
  if (changedAt - quote.quoteAt > Math.max(60_000, interval * 3000)) return '报价未更新'
  return null
}

function Label({ children }) { return h('span', { className: 'sw-tag' }, children) }

function QuoteRow({ row, quote, status, position, length, pinned, onTicker, reveal, store }) {
  const [confirm, setConfirm] = React.useState(false)
  const [expanded, setExpanded] = React.useState(false)
  const trigger = React.useRef(null)
  React.useEffect(() => {
    if (reveal === undefined) return
    setExpanded(true)
    trigger.current?.scrollIntoView({ block: 'nearest' })
    trigger.current?.focus({ preventScroll: true })
  }, [reveal])
  return h('li', { className: 'sw-row', 'data-symbol': row.id },
    h('button', { className: 'sw-quote', ref: trigger, type: 'button', 'aria-expanded': expanded, onClick: () => setExpanded(!expanded) },
      h('span', { className: 'sw-identity' },
        h('span', { className: 'sw-name' }, quote?.name || row.name || row.id),
        h('span', { className: 'sw-code' }, row.market + ' ' + row.code,
          pinned && h('span', { className: 'sw-pin-indicator', title: '置顶' }, icon('pin')))),
      h('span', { className: 'sw-price' }, priceText(quote?.last)),
      h('span', { className: 'sw-move', 'data-side': direction(quote?.changePct) }, displayPct(quote?.changePct))),
    (status || expanded) && h('div', { className: 'sw-row-meta' },
      status && h(Label, null, status),
      quote?.quoteAt && h('span', { title: fullTime(quote.quoteAt) + '（北京时间）' }, displayTime(quote.quoteAt))),
    expanded && h('div', { className: 'sw-details' },
      h('dl', null,
        ['昨收', priceText(quote?.previousClose), '今开', priceText(quote?.open), '涨跌额', displayValue(quote?.change, { sign: true }), '币种', currency(row.id)]
          .map((value, i) => h(i % 2 ? 'dd' : 'dt', { key: i }, value))),
      h('div', { className: 'sw-detail-time' }, '行情 ' + fullTime(quote?.quoteAt) + (quote ? ' · ' + sources[quote.provider] : '')),
      quote && h('div', { className: 'sw-detail-time' }, '获取 ' + fullTime(quote.fetchedAt)),
      confirm
        ? h('div', { className: 'sw-row-tools' }, h('span', null, '移除这只自选？'),
          h('button', { type: 'button', className: 'sw-text', onClick: () => setConfirm(false) }, '取消'),
          h('button', { type: 'button', className: 'sw-text sw-danger', onClick: () => store.remove(row.id) }, '移除'))
        : h('div', { className: 'sw-row-tools' },
          h('button', { type: 'button', className: 'sw-text sw-fix-ticker', 'aria-pressed': onTicker, onClick: () => store.toggleTicker(row.id) },
            onTicker ? '取消固定行情' : '固定到对话栏'),
          h(IconButton, { name: 'pin', active: pinned, label: pinned ? '取消置顶' : '置顶', onClick: () => store.pin(row.id), 'aria-pressed': pinned }),
          h(IconButton, { name: 'up', label: '上移', disabled: position <= 0, onClick: () => store.move(row.id, -1) }),
          h(IconButton, { name: 'down', label: '下移', disabled: position >= length - 1, onClick: () => store.move(row.id, 1) }),
          h('button', { className: 'sw-text sw-danger', type: 'button', onClick: () => setConfirm(true) }, '移除'))))
}

function TickerSettings({ prefs, cached, store }) {
  const rows = new Map(prefs.rows.map(row => [row.id, row]))
  return h('div', { className: 'sw-ticker-settings' },
    h('h3', null, '对话栏固定行情'),
    prefs.ticker.length ? h('ol', null, prefs.ticker.map((id, index) => {
      const name = cached[id]?.name || rows.get(id)?.name || id
      return h('li', { key: id },
        h('span', null, name),
        h(IconButton, { name: 'up', label: '上移 ' + name, disabled: index === 0, onClick: () => store.moveTicker(id, -1) }),
        h(IconButton, { name: 'down', label: '下移 ' + name, disabled: index === prefs.ticker.length - 1, onClick: () => store.moveTicker(id, 1) }),
        h(IconButton, { name: 'close', label: '取消固定 ' + name, onClick: () => store.toggleTicker(id) }))
    })) : h('p', null, '展开一只自选股，点「固定到对话栏」。'))
}

export function createPanel({ store, api, refresh, watchPanel }) {
  return function Panel({ useTabInfo }) {
    const { tab } = useTabInfo()
    const state = React.useSyncExternalStore(store.subscribe, store.get)
    const [searching, setSearching] = React.useState(false)
    const [showSettings, setShowSettings] = React.useState(false)
    const [query, setQuery] = React.useState('')
    const [lookup, setLookup] = React.useState({ key: '', matches: [], issue: null })
    const [finding, setFinding] = React.useState(false)
    const [sort, setSort] = React.useState('manual')
    const queryRef = React.useRef(null)
    const { prefs, cached, live, issues, loading, lastChecked, error } = state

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
        } catch {
          if (!controller.signal.aborted) setLookup({ key: trimmed, matches: [], issue: 'unavailable' })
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

    return h('section', { className: 'sw-panel', 'data-stock-watch': '', 'data-up-color': prefs.settings.upColor, 'aria-label': '自选行情' },
      h('style', null, stylesheet),
      h('div', { className: 'sw-heading' },
        h('div', null, h('h2', null, '自选行情'),
          h('p', { className: 'sw-subtitle', title: lastChecked ? fullTime(lastChecked) + '（北京时间）' : undefined }, lastChecked ? '最近检查 ' + displayTime(lastChecked) : 'A 股 · 港股')),
        h('div', { className: 'sw-actions' },
          h(IconButton, { name: 'plus', label: '添加股票', active: searching, 'aria-expanded': searching, onClick: () => { setShowSettings(false); setSearching(!searching) } }),
          h(IconButton, { name: 'refresh', label: '刷新行情', disabled: loading || !rows.length, onClick: () => void refresh() }),
          h(IconButton, { name: 'settings', label: '行情设置', active: showSettings, 'aria-expanded': showSettings, onClick: () => { setSearching(false); setShowSettings(!showSettings) } }))),
      error && h('p', { className: 'sw-alert', role: 'alert' }, error),
      showSettings && h('div', { className: 'sw-card sw-settings' },
        h('label', null, '盘中刷新', h('select', { value: prefs.settings.interval, onChange: e => store.configure({ interval: Number(e.target.value) }) },
          INTERVALS.map(value => h('option', { key: value, value }, value + ' 秒')))),
        h('label', null, '上涨颜色', h('select', { value: prefs.settings.upColor, onChange: e => store.configure({ upColor: e.target.value }) },
          h('option', { value: 'red' }, '红涨绿跌'), h('option', { value: 'green' }, '绿涨红跌'))),
        h(TickerSettings, { prefs, cached, store }),
        h('p', null, '行情来自新浪财经和腾讯财经。报价时间以数据源为准。')),
      searching && h('div', { className: 'sw-card' },
        h('form', { className: 'sw-search', role: 'search', onSubmit: e => { e.preventDefault(); const first = [...candidates.values()].find(row => !watched.has(row.id)); if (first) add(first) } },
          icon('search'),
          h('input', { autoComplete: 'off', maxLength: 48, placeholder: '股票名称或代码', 'aria-label': '搜索股票', value: query, ref: queryRef,
            onChange: e => setQuery(e.target.value),
            onKeyDown: e => { if (e.key === 'Escape') { e.stopPropagation(); setSearching(false) } } }),
          h(IconButton, { name: 'close', label: '关闭搜索', onClick: () => setSearching(false) })),
        waiting && h('p', { className: 'sw-message', role: 'status' }, '正在查询…'),
        !waiting && resultForQuery.issue && trimmedQuery && h('p', { className: 'sw-message' }, '搜索' + (reasons[resultForQuery.issue] || '暂不可用') + '。可直接输入带市场的代码。'),
        !waiting && !resultForQuery.issue && !candidates.size && h('p', { className: 'sw-message' },
          query.trim() ? '未找到标的。可试 SH.600519 或 HK.00700。' : '输入名称，或直接输入 SH.600519。'),
        candidates.size > 0 && h('ul', { className: 'sw-results' }, [...candidates.values()].map(row =>
          h('li', { key: row.id }, h('button', { type: 'button', onClick: () => add(row), disabled: watched.has(row.id) },
            h('span', null, row.name || row.id), h('small', null, watched.has(row.id) ? '已添加' : row.id), icon('plus')))))),
      issues.length > 0 && h('div', { className: 'sw-alert', role: 'status' },
        issues.map(issue => sources[issue.provider] + (reasons[issue.code] || '更新失败')).join(' · ')),
      rows.length > 0 ? h(React.Fragment, null,
        h('div', { className: 'sw-columns' }, h('label', null, h('span', { className: 'sw-sr' }, '排序'),
          h('select', { value: sort, onChange: e => setSort(e.target.value) },
            h('option', { value: 'manual' }, '自选顺序'), h('option', { value: 'rise' }, '涨幅优先'), h('option', { value: 'fall' }, '跌幅优先'))),
        h('span', null, '最新价'), h('span', null, '涨跌幅')),
        h('ul', { className: 'sw-list', 'aria-label': '股票列表' }, rows.map(row => h(QuoteRow, {
          key: row.id, row, quote: cached[row.id], status: quoteStatus(row, cached[row.id], live[row.id], lastChecked ?? Date.now(), prefs.settings.interval),
          position: position.get(row.id), length: rows.length, pinned: row.id === prefs.pinned,
          onTicker: prefs.ticker.includes(row.id),
          reveal: tab.visible && tab.navigation?.params?.symbol === row.id ? tab.navigation.revision : undefined,
          store,
        }))),
        h('div', { className: 'sw-foot' }, loading ? '正在更新行情…' : rows.length + ' 只自选 · 行情时间为北京时间'))
        : h('div', { className: 'sw-empty' },
          h('span', { className: 'sw-empty-icon' }, icon('chart')),
          h('h3', null, '添加第一只自选'),
          h('p', null, '搜索股票，或从常用标的开始。'),
          h('div', { className: 'sw-seeds' }, SEEDS.map(row => h('button', {
            key: row.id, className: 'sw-pick', type: 'button', onClick: () => add(row),
          }, h('span', null, row.name), icon('plus'))))))
  }
}
