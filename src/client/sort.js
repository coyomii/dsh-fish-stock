/**
 * Row ordering shared by the watchlist and its tests. Pinned rows stay on
 * top in every mode; `name`/`nameDesc` use the Chinese collator so 拼音 order
 * matches what a reader expects, while `rise`/`fall` sort by change percent
 * and put rows without a quote last.
 */
const nameCollator = new Intl.Collator('zh-Hans-CN', { numeric: true, sensitivity: 'base' })

export function sortRows(rows, { sort = 'manual', cached = {}, pinned = null } = {}) {
  return [...rows].sort((a, b) => {
    const pinnedFirst = Number(b.id === pinned) - Number(a.id === pinned)
    if (pinnedFirst || sort === 'manual') return pinnedFirst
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
