/**
 * Row ordering shared by the watchlist and its tests. Pinned rows stay on
 * top in every mode; `name`/`nameDesc` use the Chinese collator so 拼音 order
 * matches what a reader expects; `added`/`addedAsc` follow when a stock first
 * entered the watchlist, falling back to the master-list index for rows saved
 * before `addedAt` existed; `rise`/`fall` sort by change percent and put rows
 * without a quote last.
 */
const nameCollator = new Intl.Collator('zh-Hans-CN', { numeric: true, sensitivity: 'base' })

export function sortRows(rows, { sort = 'manual', cached = {}, pinned = null, order = null } = {}) {
  const index = order ?? new Map(rows.map((row, position) => [row.id, position]))
  const addedAt = row => Number.isFinite(row.addedAt) ? row.addedAt : (index.get(row.id) ?? 0)
  return [...rows].sort((a, b) => {
    const pinnedFirst = Number(b.id === pinned) - Number(a.id === pinned)
    if (pinnedFirst || sort === 'manual') return pinnedFirst
    if (sort === 'added' || sort === 'addedAsc') {
      const compared = addedAt(a) - addedAt(b)
      return sort === 'added' ? -compared : compared
    }
    if (sort === 'name' || sort === 'nameDesc') {
      const compared = nameCollator.compare(a.name || a.id, b.name || b.id)
      return sort === 'name' ? compared : -compared
    }
    const aPct = cached[a.id]?.changePct
    const bPct = cached[b.id]?.changePct
    if (aPct == null || bPct == null) return Number(aPct == null) - Number(bPct == null)
    return sort === 'rise' ? bPct - aPct : aPct - bPct
  })
}
/** Move one item inside a list, used by the custom-order drag editor. */
export function moveItem(list, from, to) {
  if (!Array.isArray(list)) return list
  const next = [...list]
  if (from < 0 || from >= next.length || to < 0 || to >= next.length || from === to) return next
  next.splice(to, 0, next.splice(from, 1)[0])
  return next
}
/**
 * What a click on 自定义排序 means, given the current sort mode and whether an
 * order edit is in progress: other sorts -> apply the saved order; already
 * showing it -> start editing; editing -> leave without saving.
 */
export function manualSortAction(sort, editing) {
  if (editing) return 'cancel'
  return sort === 'manual' ? 'edit' : 'apply'
}