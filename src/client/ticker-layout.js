export const CHIP_WIDTH = 110
export const MORE_WIDTH = 46
export const GAP = 6

export function visibleTickerCount(total, width) {
  for (let count = Math.min(total, 3); count >= 0; count--) {
    const hasMore = count < total
    const required = count * CHIP_WIDTH + (hasMore ? MORE_WIDTH : 0) + Math.max(0, count + Number(hasMore) - 1) * GAP
    if (required <= width) return count
  }
  return 0
}

export function quoteSymbols(prefs, panelVisible, tickerVisible) {
  if (panelVisible) return prefs.rows.map(row => row.id)
  return tickerVisible ? prefs.ticker : []
}
