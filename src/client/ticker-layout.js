export const CHIP_MIN = 104
export const CHIP_MAX = 126
export const MORE_WIDTH = 46
export const GAP = 6
export const MAX_VISIBLE = 3

/** Approximate advance width of one character at the chip's font size. */
function textWidth(text) {
  let width = 0
  for (const char of String(text ?? '')) {
    width += /[\u2e80-\u9fff\uff00-\uffef]/.test(char) ? 11 : 6.2
  }
  return width
}

/**
 * Chip width follows its label so a four-character name fits without an
 * ellipsis; the bounds keep a row of chips scannable.
 */
export function chipWidth(name, pct) {
  const wanted = 32 + textWidth(name) + textWidth(pct)
  return Math.round(Math.max(CHIP_MIN, Math.min(CHIP_MAX, wanted)))
}

/**
 * How many chips fit before the overflow button, given the widths of the chips
 * in display order.
 */
export function visibleTickerCount(chipWidths, available) {
  const total = chipWidths.length
  for (let count = Math.min(total, MAX_VISIBLE); count >= 0; count--) {
    const hasMore = count < total
    const used = chipWidths.slice(0, count).reduce((sum, width) => sum + width, 0)
      + (hasMore ? MORE_WIDTH : 0)
      + Math.max(0, count + Number(hasMore) - 1) * GAP
    if (used <= available) return count
  }
  return 0
}

export function quoteSymbols(prefs, panelVisible, tickerVisible) {
  if (panelVisible) return prefs.rows.map(row => row.id)
  return tickerVisible ? prefs.ticker : []
}
