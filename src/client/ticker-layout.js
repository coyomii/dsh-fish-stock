export const CHIP_MIN = 104
export const CHIP_MAX = 150
export const MORE_WIDTH = 46
export const GAP = 6
export const MAX_COLUMNS = 3
export const MAX_ROWS = 3
export const CHIP_HEIGHT = 26
export const DENSE_HEIGHT = 24
export const DENSE_GAP = 4

const NAME_FONT = 400
const PCT_FONT = 650

let canvasContext
let canvasFont

/** Exact text advance width for the chip font, when a DOM is available. */
function measureText(text, weight, family) {
  const value = String(text ?? '')
  if (typeof document !== 'undefined') {
    try {
      if (!canvasContext) {
        const canvas = document.createElement('canvas')
        canvasContext = canvas.getContext('2d')
      }
      const font = weight + ' 11px ' + (family || 'system-ui, sans-serif')
      if (canvasContext && font !== canvasFont) {
        canvasContext.font = font
        canvasFont = font
      }
      if (canvasContext) {
        const width = canvasContext.measureText(value).width
        if (Number.isFinite(width) && width > 0) return Math.ceil(width)
      }
    } catch {
      // Fall through to the character estimate (no canvas in this context).
    }
  }
  let width = 0
  for (const char of value) width += /[\u2e80-\u9fff\uff00-\uffef]/.test(char) ? 11 : 6.2
  return Math.round(width)
}

/**
 * Chip width from the measured label rather than a character-count guess: a
 * four-character name must not lose a character to the status dot or the
 * percentage. `family` is the resolved page font, so the measurement matches
 * the font the chip actually renders with.
 */
export function chipWidth(name, pct, family) {
  // 34px is the chip chrome (padding 14 + status slot 12 + two 4px gaps); the
  // extra 3px absorbs canvas-vs-layout rounding so the name never sheds a glyph.
  const wanted = 37 + measureText(name, NAME_FONT, family) + measureText(pct, PCT_FONT, family)
  return Math.round(Math.max(CHIP_MIN, Math.min(CHIP_MAX, wanted)))
}

/**
 * How many rows of chips the header can host, and at which density. Three rows
 * only fit with the denser chip, so the caller must apply the returned height.
 */
export function rowsFor(headerHeight) {
  if (!Number.isFinite(headerHeight)) return { rows: 1, height: CHIP_HEIGHT, gap: GAP }
  if (headerHeight - 8 >= MAX_ROWS * DENSE_HEIGHT + (MAX_ROWS - 1) * DENSE_GAP) {
    return { rows: MAX_ROWS, height: DENSE_HEIGHT, gap: DENSE_GAP }
  }
  if (headerHeight - 8 >= 2 * CHIP_HEIGHT + GAP) return { rows: 2, height: CHIP_HEIGHT, gap: GAP }
  return { rows: 1, height: CHIP_HEIGHT, gap: GAP }
}

/**
 * Fit chips into a right-aligned grid of up to `rows` rows and `columnsMax`
 * columns. Returns how many chips to show and whether the overflow control is
 * needed; column width is the widest chip in that column so rows stay aligned.
 */
export function gridLayout(widths, { available, rows = 1, gap = GAP, columnsMax = MAX_COLUMNS, moreWidth = MORE_WIDTH } = {}) {
  const total = widths.length
  const cap = Math.max(1, rows) * columnsMax
  for (let show = Math.min(total, cap); show >= 0; show--) {
    const over = total > show
    const cells = show + (over ? 1 : 0)
    if (cells === 0) return { show: 0, over: false, columns: 1, rows: 1 }
    const columns = Math.min(columnsMax, cells)
    const usedRows = Math.ceil(cells / columns)
    if (usedRows > rows) continue
    let used = 0
    for (let column = 0; column < columns; column++) {
      let widest = 0
      for (let index = column; index < cells; index += columns) {
        widest = Math.max(widest, index < show ? widths[index] : moreWidth)
      }
      used += widest
    }
    used += (columns - 1) * gap
    if (used <= available) return { show, over, columns, rows: usedRows }
  }
  return { show: 0, over: total > 0, columns: 1, rows: 1 }
}

export function quoteSymbols(prefs, panelVisible, tickerVisible) {
  if (panelVisible) return prefs.rows.map(row => row.id)
  return tickerVisible ? prefs.ticker : []
}
