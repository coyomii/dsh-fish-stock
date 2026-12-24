import React from 'react'
import { displayClockSeconds } from '../shared/time.js'
import { MAX_GROUP_NAME, SEEDS, symbol } from '../shared/model.js'
import { DEFAULT_GROUP } from './state.js'
import { strings, t } from './strings.js'
import { manualSortAction, moveItem, sortRows } from './sort.js'
import { quoteStatus, summarizeQuotes } from './view.js'
import { h, icon, IconButton } from './ui.js'
import { groupLabel, reasonText, sourceName } from './format.js'
import { Menu, SortMenu, rowActions } from './menus.js'
import { ConfirmBar } from './confirm-bar.js'
import { QuoteRow } from './quote-row.js'
import { Detail } from './detail.js'
import { SettingsView } from './settings.js'
import stylesheet from './panel.css'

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
    const [heroId, setHeroId] = React.useState(null)
    const heroRef = React.useRef(null)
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
    const [groupIndicator, setGroupIndicator] = React.useState(null)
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
        // Switching groups is allowed while searching: keep the field and results open
        // so the add is retargeted to the group the user actually wants.
        if (event.target.closest?.('.sw-group-pill, .sw-strip-arrow')) return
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
      releaseHero()
      setHeroId(null)
      if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) { setSelected(null); setConfirm(null); return }
      setConfirm(null)
      setDetailClosing(true)
    }

    function finishCloseDetail() {
      setDetailClosing(false)
      setSelected(null)
      setConfirm(null)
    }

    function releaseHero() {
      const hero = heroRef.current
      if (!hero) return
      heroRef.current = null
      for (const animation of hero.animations) {
        try { animation.cancel() } catch { /* already finished */ }
      }
      hero.ghost.remove()
      if (hero.row) hero.row.style.opacity = ''
      if (hero.detail) {
        const style = hero.detail.style
        style.height = ''
        style.marginTop = ''
        style.paddingTop = ''
        style.paddingBottom = ''
        style.overflow = ''
        style.pointerEvents = ''
        style.position = ''
        style.zIndex = ''
      }
    }

    function startHero(id, element) {
      releaseHero()
      setHeroId(null)
      if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return
      const panel = panelRef.current
      const row = element?.closest?.('.sw-row')
      if (!panel || !row) return
      const alreadyOpen = Boolean(panel.querySelector('.sw-detail'))
      const box = row.getBoundingClientRect()
      const panelBox = panel.getBoundingClientRect()
      const ghost = row.cloneNode(true)
      for (const attr of ['data-selected', 'data-flash', 'data-locked', 'data-dragging', 'data-editing', 'data-batch', 'data-picked']) {
        ghost.removeAttribute(attr)
      }
      ghost.removeAttribute('data-symbol')
      const quoteButton = ghost.querySelector('.sw-quote')
      for (const attr of ['aria-current', 'aria-expanded', 'aria-controls', 'aria-pressed']) quoteButton?.removeAttribute(attr)
      for (const node of ghost.querySelectorAll('.sw-row-actions')) node.remove()
      ghost.classList.add('sw-hero-ghost')
      ghost.setAttribute('aria-hidden', 'true')
      ghost.setAttribute('inert', '')
      ghost.style.left = box.left - panelBox.left + 'px'
      ghost.style.top = box.top - panelBox.top + 'px'
      ghost.style.width = box.width + 'px'
      ghost.style.height = box.height + 'px'
      panel.appendChild(ghost)
      row.style.opacity = '0'
      heroRef.current = {
        id, ghost, row, animations: [], mode: alreadyOpen ? 'switch' : 'open',
        from: { left: box.left - panelBox.left, top: box.top - panelBox.top, width: box.width, height: box.height },
      }
      setHeroId(id)
    }

    React.useLayoutEffect(() => {
      if (!heroId || heroId !== selected) return undefined
      const hero = heroRef.current
      const panel = panelRef.current
      if (!hero || hero.id !== heroId || !panel) return undefined
      const detailEl = panel.querySelector('.sw-detail')
      if (!detailEl) {
        releaseHero()
        setHeroId(null)
        return undefined
      }

      const from = hero.from
      const panelBox = panel.getBoundingClientRect()
      const detailBox = detailEl.getBoundingClientRect()
      const HERO_SLOW = 1 // 1 = normal 900ms hero; set to 10 for a slow inspection preview
      const total = 900 * HERO_SLOW
      let animations = []

      // getComputedStyle is live: read the natural metrics before overriding them.
      const computedStyle = getComputedStyle(detailEl)
      const marginTop0 = parseFloat(computedStyle.marginTop) || 0
      const paddingTop0 = parseFloat(computedStyle.paddingTop) || 0
      const paddingBottom0 = parseFloat(computedStyle.paddingBottom) || 0
      const full = detailBox.height
      const to = {
        left: detailBox.left - panelBox.left, top: detailBox.top - panelBox.top,
        width: detailBox.width, height: full,
      }
      const h0 = Math.min(from.height, full)
      const T1 = Math.round(total * 0.42)
      const T2 = total - T1
      const ease = 'cubic-bezier(.4,0,.2,1)'
      const ghostStyle = getComputedStyle(hero.ghost)
      hero.detail = detailEl
      detailEl.style.overflow = 'hidden'
      detailEl.style.pointerEvents = 'none'
      detailEl.style.position = 'relative'
      detailEl.style.zIndex = '96'

      if (hero.mode === 'open') {
        // Reserve the sheet's space while the row is still flying: the list and footer
        // make room smoothly instead of jumping when the card lands.
        detailEl.style.height = '0px'
        detailEl.style.marginTop = '0px'
        detailEl.style.paddingTop = '0px'
        detailEl.style.paddingBottom = '0px'
        animations.push(detailEl.animate([
          { height: '0px', marginTop: '0px', paddingTop: '0px', paddingBottom: '0px' },
          { height: full + 'px', marginTop: marginTop0 + 'px', paddingTop: paddingTop0 + 'px', paddingBottom: paddingBottom0 + 'px' },
        ], { duration: T1, easing: ease, fill: 'both' }))
      }

      // The clicked row lifts off: its square, transparent box rounds and gains the card's shadow.
      animations.push(hero.ghost.animate([
        {
          backgroundColor: getComputedStyle(hero.row).backgroundColor, borderColor: 'rgba(0, 0, 0, 0)', borderWidth: '0px',
          borderRadius: '0px', boxShadow: '0 0 0 rgba(0, 0, 0, 0)',
        },
        {
          backgroundColor: ghostStyle.backgroundColor, borderColor: ghostStyle.borderTopColor, borderWidth: '1px',
          borderRadius: '10px', boxShadow: '0 14px 34px #18243b2e',
        },
      ], { duration: 220 * HERO_SLOW, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'both' }))

      // Fly to the sheet's top-left corner keeping the row height, then unfold to the full card.
      animations.push(hero.ghost.animate([
        { left: from.left + 'px', top: from.top + 'px', width: from.width + 'px', height: from.height + 'px' },
        { left: to.left + 'px', top: to.top + 'px', width: to.width + 'px', height: h0 + 'px' },
      ], { duration: T1, easing: ease, fill: 'both' }))
      animations.push(hero.ghost.animate([
        { left: to.left + 'px', top: to.top + 'px', width: to.width + 'px', height: h0 + 'px', boxShadow: '0 14px 34px #18243b2e' },
        { left: to.left + 'px', top: to.top + 'px', width: to.width + 'px', height: full + 'px', boxShadow: '0 0 0 rgba(0, 0, 0, 0)' },
      ], { duration: T2, delay: T1, easing: ease, fill: 'forwards' }))
      // The real sheet sits above the shell and is unclipped from the top, so its facts
      // appear as the card grows (no empty shell followed by a pop).
      animations.push(detailEl.animate([
        { clipPath: `inset(0px 0px ${Math.max(0, full - h0)}px 0px)` },
        { clipPath: 'inset(0px 0px 0px 0px)' },
      ], { duration: T2, delay: T1, easing: ease, fill: 'both' }))
      const showStart = T1 - 16 * HERO_SLOW
      animations.push(detailEl.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 150 * HERO_SLOW, delay: showStart, easing: 'ease-out', fill: 'both',
      }))
      const content = hero.ghost.querySelector('.sw-quote')
      const fade = content?.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 96 * HERO_SLOW, delay: showStart - 96 * HERO_SLOW, easing: 'ease-in', fill: 'both',
      })
      if (fade) animations.push(fade)

      const revealRow = hero.row.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 180 * HERO_SLOW, delay: Math.round(total * 0.42), fill: 'both',
      })
      animations.push(revealRow)
      hero.animations = animations

      let active = true
      const settle = () => {
        if (!active || heroRef.current !== hero) return
        releaseHero()
        setHeroId(current => (current === heroId ? null : current))
      }
      const finished = animations.map(animation => animation.finished.catch(() => {}))
      Promise.all(finished).then(settle)
      return () => {
        active = false
        for (const animation of animations) {
          try { animation.cancel() } catch { /* already finished */ }
        }
        if (heroRef.current === hero) releaseHero()
      }
    }, [heroId, selected])
    React.useEffect(() => {
      if (heroId && heroId !== selected) setHeroId(null)
    }, [heroId, selected])
    React.useEffect(() => () => releaseHero(), [])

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
      // Search stays open across a group switch; put the caret back so typing continues.
      if (searching) queryRef.current?.focus({ preventScroll: true })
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
    const measureGroupIndicator = React.useCallback(() => {
      const strip = stripRef.current
      const active = strip?.querySelector('.sw-group-pill[data-active]')
      if (!strip || !active) {
        setGroupIndicator(null)
        return
      }
      const stripBox = strip.getBoundingClientRect()
      const box = active.getBoundingClientRect()
      const next = {
        left: Math.round((box.left - stripBox.left + strip.scrollLeft) * 100) / 100,
        width: Math.round(box.width * 100) / 100,
      }
      setGroupIndicator(current => (current && current.left === next.left && current.width === next.width ? current : next))
    }, [])

    const scrollStrip = React.useCallback(direction => {
      stripRef.current?.scrollBy({ left: direction * 96, behavior: 'smooth' })
    }, [])

    React.useLayoutEffect(() => { updateStripEdges() })
    React.useLayoutEffect(() => { measureGroupIndicator() }, [activeGroup.id, groups, localeVersion, measureGroupIndicator])
    React.useEffect(() => {
      const node = stripRef.current
      if (!node || typeof ResizeObserver === 'undefined') return
      const observer = new ResizeObserver(() => { updateStripEdges(); measureGroupIndicator() })
      observer.observe(node)
      return () => observer.disconnect()
    }, [updateStripEdges, measureGroupIndicator])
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
            h('div', {
              className: 'sw-group-tabs', ref: stripRef, onScroll: updateStripEdges,
              'data-indicator': groupIndicator ? 'true' : undefined,
            },
              groupIndicator && h('span', {
                className: 'sw-group-indicator', 'aria-hidden': true,
                style: { width: groupIndicator.width + 'px', transform: 'translateX(' + groupIndicator.left + 'px)' },
              }),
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
                onSelect: (id, element) => {
                  // Re-clicking the selected row keeps the card as-is instead of replaying the flight.
                  if (id !== selected || detailClosing) startHero(id, element)
                  setSelected(id)
                  setDetailClosing(false)
                  setConfirm(null)
                },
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
            heroActive: heroId === selectedRow.id,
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
