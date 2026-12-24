import React from 'react'
import { eventCombo } from '../shared/shortcut.js'
import { INTERVALS, MAX_GROUPS, MAX_GROUP_NAME } from '../shared/model.js'
import { h, IconButton } from './ui.js'
import { groupLabel } from './format.js'
import { t } from './strings.js'
import { DEFAULT_GROUP } from './state.js'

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

export function SettingsView({ prefs, cached, stats, store, onDone, onConfirmGroup }) {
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
