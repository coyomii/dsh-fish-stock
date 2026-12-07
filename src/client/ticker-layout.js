export const CHIP_MIN = 104
export const CHIP_MAX = 150
export const GAP = 6
export const MAX_COLUMNS = 3
export const MAX_ROWS = 2
export const MAX_VISIBLE = MAX_ROWS * MAX_COLUMNS
export const CHIP_HEIGHT = 26
/** Width the overflow badge reserves beside the grid (24px badge + one gap). */
export const BADGE_WIDTH = 30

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
 * How many rows of chips the header can host. Two rows of 26px chips plus the
 * gap and margins is the ceiling; taller headers stay at two.
 */
export function rowsFor(headerHeight) {
  if (!Number.isFinite(headerHeight)) return { rows: 1, height: CHIP_HEIGHT, gap: GAP }
  if (headerHeight - 8 >= MAX_ROWS * CHIP_HEIGHT + (MAX_ROWS - 1) * GAP) return { rows: MAX_ROWS, height: CHIP_HEIGHT, gap: GAP }
  return { rows: 1, height: CHIP_HEIGHT, gap: GAP }
}

/**
 * Fit chips into a right-aligned grid of up to `rows` rows and `columnsMax`
 * columns. The overflow badge is not a cell: it sits beside the grid, so a full
 * grid keeps all its chips and `over` only reports that more are pinned.
 * Column width is the widest chip in that column so rows stay aligned.
 */
export function gridLayout(widths, { available, rows = 1, gap = GAP, columnsMax = MAX_COLUMNS } = {}) {
  const total = widths.length
  const cap = Math.max(1, rows) * columnsMax
  for (let show = Math.min(total, cap); show >= 1; show--) {
    const columns = Math.min(columnsMax, show)
    const usedRows = Math.ceil(show / columns)
    if (usedRows > rows) continue
    let used = 0
    for (let column = 0; column < columns; column++) {
      let widest = 0
      for (let index = column; index < show; index += columns) widest = Math.max(widest, widths[index])
      used += widest
    }
    used += (columns - 1) * gap
    if (used <= available) return { show, over: total > show, columns, rows: usedRows }
  }
  return { show: 0, over: total > 0, columns: 1, rows: 1 }
}

/**
 * Grid cell for the chip at `index` in a row-major grid of `columns`. Chips get
 * explicit cells so the badge's extra narrow column never absorbs one of them.
 */
export function gridPlacement(index, columns) {
  const width = Math.max(1, columns)
  return { row: Math.floor(index / width) + 1, column: (index % width) + 1 }
}

export function quoteSymbols(prefs, panelVisible, tickerVisible) {
  if (panelVisible) return prefs.rows.map(row => row.id)
  return tickerVisible ? prefs.ticker : []
}
