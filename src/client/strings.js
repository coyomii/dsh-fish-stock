/**
 * One dictionary, one translator. `installStrings()` reads the Harness locale
 * service when the composition provides it and re-installs on a locale change;
 * without it the module falls back to the browser language, then to Chinese.
 * `t()` reads the dictionary at call time, so components need no plumbing.
 */

const zh = {
  'tab.title': '自选行情',
  'guide.description': '查看 A 股和港股报价',
  'footer.tip': '请先打开一个会话。',

  'panel.label': '自选行情',
  'panel.title': '自选行情',
  'panel.subtitle.checked': '最近检查 {time}',
  'panel.subtitle.markets': 'A 股 · 港股',

  'action.add': '添加股票',
  'action.search': '搜索',
  'action.back': '返回',
  'action.refresh': '刷新行情',
  'action.settings': '行情设置',
  'action.closeSearch': '关闭搜索',
  'action.cancel': '取消',
  'action.confirm': '确定',
  'confirm.delete': '确认删除',
  'undo.action': '撤销',
  'undo.removed': '已移除 1 只股票',
  'undo.groupRemoved': '已删除分组「{name}」',
  'undo.batchRemoved': '已删除 {count} 只股票',
  'action.save': '保存',
  'action.remove': '移除',
  'action.removeGroup': '从当前分组移除',
  'action.removeAll': '从所有分组移除',
  'action.pin': '置顶',
  'action.unpin': '取消置顶',
  'action.moveUp': '上移',
  'action.moveDown': '下移',
  'action.pinNamed': '置顶 {name}',
  'action.unpinNamed': '取消置顶 {name}',
  'action.moveUpNamed': '上移 {name}',
  'action.moveDownNamed': '下移 {name}',
  'action.tickerOn': '取消固定行情',
  'action.tickerOff': '固定到对话栏',
  'action.tickerMoveUp': '对话栏前移',
  'action.tickerMoveDown': '对话栏后移',

  'settings.interval': '盘中刷新',
  'settings.quote': '行情',
  'settings.exportLabel': '自选 JSON',
  'settings.interval.option': '{seconds} 秒',
  'settings.upColor': '上涨颜色',
  'settings.upColor.red': '红涨绿跌',
  'settings.upColor.green': '绿涨红跌',
  'settings.shortcut': '快捷键',
  'settings.shortcut.press': '按下快捷键…',
  'settings.shortcut.none': '未设置',
  'settings.shortcut.clear': '清除',
  'settings.shortcut.hint': '按下即开关行情面板',
  'settings.tickerShortcut': '对话栏行情快捷键',
  'settings.tickerShortcut.hint': '显示或隐藏对话栏里的固定行情',
  'settings.source': '行情来自新浪财经和腾讯财经。报价时间以数据源为准。',

  'ticker.section': '对话栏固定行情',
  'ticker.empty': '展开一只自选股，点「固定到对话栏」。',
  'ticker.group': '固定行情',
  'ticker.more': '另外 {count} 只固定股票',
  'ticker.quoteTime': '行情时间 {time}',

  'search.placeholder': '股票名称或代码',
  'search.label': '搜索股票',
  'search.waiting': '正在查询…',
  'search.failed': '搜索{reason}。可直接输入带市场的代码。',
  'search.empty': '未找到标的。可试 SH.600519 或 HK.00700。',
  'search.emptyHint': '输入名称，或直接输入 SH.600519。',
  'search.added': '已添加',
  'search.recent': '最近搜索',
  'search.recentEmpty': '输入名称或代码开始搜索',
  'action.clear': '清空',
  'group.default': '自选',
  'group.new': '新建分组',
  'group.scrollBack': '向前滚动分组',
  'group.scrollForward': '向后滚动分组',
  'group.namePlaceholder': '分组名称',
  'group.rename': '重命名分组',
  'group.delete': '删除分组',
  'group.moveLeft': '左移分组',
  'group.moveRight': '右移分组',
  'group.deleteConfirm': '删除分组「{name}」？仅属于该分组的 {count} 只股票会一并从自选中删除。',
  'group.deleteNamed': '删除分组「{name}」',
  'group.moveTo': '移动到分组',
  'group.moveToNew': '新建分组并移动…',
  'group.addTo': '将添加到：{name}',
  'group.count': '{name} · {count} 只',
  'group.countShort': '{count} 只',
  'group.manage': '管理分组',
  'group.add': '添加',
  'group.added': '已创建「{name}」',
  'group.deleted': '已删除「{name}」',
  'group.renameFailed': '重命名失败',
  'group.remove': '删除',
  'group.empty': '这个分组还没有股票',
  'error.groupLimit': '分组最多 {count} 个',

  'sort.label': '排序',
  'sort.manual': '自定义排序',
  'sort.byName': '按名称升序',
  'sort.addedShort': '添加时间',
  'sort.nameShort': '名称',
  'sort.changeShort': '涨跌幅',
  'sort.byNameDesc': '按名称降序',
  'sort.byRise': '按涨幅排序',
  'sort.byFall': '按跌幅排序',
  'sort.restore': '恢复自选顺序',
  'sort.flip': '切换正序 / 倒序',
  'sort.descToggle': '倒序',
  'sort.ascToggle': '正序',
  'sort.save': '保存为自定义排序',
  'order.editing': '拖动调整顺序',
  'order.editHint': '已恢复自定义排序 · 再次点击可进入编辑',
  'sort.rise': '涨幅优先',
  'sort.fall': '跌幅优先',

  'columns.price': '最新价',
  'columns.change': '涨跌幅',
  'columns.name': '名称',
  'list.label': '股票列表',
  'foot.loading': '正在更新行情…',
  'foot.count': '{count} 只自选',
  'foot.breadth': '{count} 只 · 涨 {up} 跌 {down}',
  'foot.checked': '最近检查 {time}',
  'foot.summary': '{count} 只自选 · 最近检查 {time}',
  'action.more': '更多',
  'summary.title': '自选涨跌',
  'summary.up': '{count} 涨',
  'summary.down': '{count} 跌',
  'summary.flat': '{count} 平',
  'summary.empty': '暂无有效报价',
  'summary.label': '上涨 {up} 只，下跌 {down} 只，平盘 {flat} 只',
  'detail.pinned': '已固定',
  'action.pinShort': '固定',
  'action.closeDetail': '关闭详情',

  'empty.title': '添加第一只自选',
  'empty.body': '搜索股票，或从常用标的开始。',

  'row.pinned': '置顶',
  'row.previousSession': '上一交易日 {pct}',
  'row.timeTitle': '{time}（北京时间）',
  'row.prevClose': '昨收',
  'row.open': '今开',
  'row.high': '最高',
  'row.low': '最低',
  'row.volume': '成交量',
  'row.amount': '成交额',
  'row.change': '涨跌额',
  'row.currency': '币种',
  'row.quote': '行情 {time}',
  'row.fetched': '获取 {time}',
  'row.confirm': '移除这只自选？',
  'row.confirmAll': '从所有分组移除这只自选？',

  'menu.label': '{name} 快捷操作',
  'menu.open': '打开详情',
  'menu.unpin': '取消固定',
  'menu.remove': '从自选移除',

  'status.halted': '停牌',
  'status.cached': '缓存',
  'status.sourceError': '源异常',
  'status.noTrade': '暂无成交',
  'status.pending': '待报价',
  'status.closed': '休市',
  'status.break': '午间休市',
  'status.unknownTime': '时间未知',
  'status.stale': '报价未更新',

  'reason.rate': '请求受限',
  'reason.timeout': '请求超时',
  'reason.format': '数据格式异常',
  'reason.network': '连接失败',
  'reason.unavailable': '暂时不可用',
  'reason.http': '暂时不可用',
  'reason.busy': '查询繁忙',

  'source.sina': '新浪',
  'source.tencent': '腾讯',
  'source.host': '行情服务',

  'error.save': '保存失败，自选列表未更改。',
  'error.limit': '自选已达到 {count} 只。',

  'settings.title': '行情设置',
  'settings.done': '完成',
  'settings.data': '自选数据',
  'settings.export': '复制自选（JSON）',
  'settings.copied': '已复制',
  'settings.import': '从 JSON 导入',
  'settings.importPlaceholder': '粘贴导出的 JSON，或只有代码的列表（SH.600519、HK.00700）',
  'settings.importRun': '导入',
  'settings.importResult': '新增 {added} 只，跳过 {skipped} 项',
  'settings.importInvalid': '无法识别的 JSON 或代码列表。',
  'settings.importEmpty': '没有可导入的新标的。',
  'settings.exportFallback': '无法写入剪贴板，内容已放到下面文本框。',
  'settings.disclaimer': '行情仅供个人参考，不构成投资建议。',
  'settings.stats': '本机统计',
  'settings.statsValue': '打开 {opened} 次 · 刷新 {refreshes} 次 · 失败 {failures} 次',

  'batch.enter': '批量删除股票',
  'batch.title': '批量删除股票',
  'batch.count': '已选 {count} 只',
  'batch.all': '全选',
  'batch.none': '取消全选',
  'batch.delete': '删除所选',
  'batch.confirm': '从自选删除 {count} 只股票？',
  'batch.confirmNote': '会从所有分组和对话栏固定里一并移除。',
  'batch.confirmYes': '确认删除',
  'batch.tip': '点击股票勾选，可多选',
}

const en = {
  'tab.title': 'Stock watch',
  'guide.description': 'A-share and Hong Kong quotes',
  'footer.tip': 'Open a session first.',

  'panel.label': 'Stock watch',
  'panel.title': 'Stock watch',
  'panel.subtitle.checked': 'Checked {time}',
  'panel.subtitle.markets': 'A-shares · Hong Kong',

  'action.add': 'Add stock',
  'action.search': 'Search',
  'action.back': 'Back',
  'action.refresh': 'Refresh quotes',
  'action.settings': 'Quote settings',
  'action.closeSearch': 'Close search',
  'action.cancel': 'Cancel',
  'action.confirm': 'OK',
  'confirm.delete': 'Confirm delete',
  'undo.action': 'Undo',
  'undo.removed': 'Removed 1 stock',
  'undo.groupRemoved': 'Deleted group "{name}"',
  'undo.batchRemoved': 'Removed {count} stocks',
  'action.save': 'Save',
  'action.remove': 'Remove',
  'action.removeGroup': 'Remove from this group',
  'action.removeAll': 'Remove from all groups',
  'action.pin': 'Pin',
  'action.unpin': 'Unpin',
  'action.moveUp': 'Move up',
  'action.moveDown': 'Move down',
  'action.pinNamed': 'Pin {name}',
  'action.unpinNamed': 'Unpin {name}',
  'action.moveUpNamed': 'Move {name} up',
  'action.moveDownNamed': 'Move {name} down',
  'action.tickerOn': 'Unpin from composer',
  'action.tickerOff': 'Pin to composer',
  'action.tickerMoveUp': 'Move up in the pin bar',
  'action.tickerMoveDown': 'Move down in the pin bar',

  'settings.interval': 'Session refresh',
  'settings.quote': 'Quotes',
  'settings.exportLabel': 'Watchlist JSON',
  'settings.interval.option': '{seconds}s',
  'settings.upColor': 'Up color',
  'settings.upColor.red': 'Red up, green down',
  'settings.upColor.green': 'Green up, red down',
  'settings.shortcut': 'Shortcut',
  'settings.shortcut.press': 'Press keys…',
  'settings.shortcut.none': 'Not set',
  'settings.shortcut.clear': 'Clear',
  'settings.shortcut.hint': 'Opens or closes the panel',
  'settings.tickerShortcut': 'Composer quotes shortcut',
  'settings.tickerShortcut.hint': 'Shows or hides the pinned quotes in the composer',
  'settings.source': 'Quotes come from Sina and Tencent. Quote times follow the source.',

  'ticker.section': 'Pinned in the composer',
  'ticker.empty': 'Expand a stock and choose "Pin to composer".',
  'ticker.group': 'Pinned quotes',
  'ticker.more': '{count} more pinned stocks',
  'ticker.quoteTime': 'quoted {time}',

  'search.placeholder': 'Stock name or code',
  'search.label': 'Search stocks',
  'search.waiting': 'Searching…',
  'search.failed': 'Search {reason}. You can type a market-qualified code instead.',
  'search.empty': 'No match. Try SH.600519 or HK.00700.',
  'search.emptyHint': 'Type a name, or a code like SH.600519.',
  'search.added': 'Added',
  'search.recent': 'Recent',
  'search.recentEmpty': 'Type a name or code to search',
  'action.clear': 'Clear',
  'group.default': 'Watchlist',
  'group.new': 'New group',
  'group.scrollBack': 'Scroll groups back',
  'group.scrollForward': 'Scroll groups forward',
  'group.namePlaceholder': 'Group name',
  'group.rename': 'Rename group',
  'group.delete': 'Delete group',
  'group.moveLeft': 'Move group left',
  'group.moveRight': 'Move group right',
  'group.deleteConfirm': 'Delete "{name}"? Its {count} stocks that are only in this group will also be removed from the watchlist.',
  'group.deleteNamed': 'Delete "{name}"',
  'group.moveTo': 'Move to group',
  'group.moveToNew': 'New group and move…',
  'group.addTo': 'Adding to {name}',
  'group.count': '{name} · {count} stocks',
  'group.countShort': '{count} stocks',
  'group.manage': 'Manage groups',
  'group.add': 'Add',
  'group.added': 'Created "{name}"',
  'group.deleted': 'Deleted "{name}"',
  'group.renameFailed': 'Rename failed',
  'group.remove': 'Remove',
  'group.empty': 'No stocks in this group yet',
  'error.groupLimit': 'At most {count} groups',

  'sort.label': 'Sort',
  'sort.manual': 'Custom order',
  'sort.byName': 'Sort by name',
  'sort.addedShort': 'Added',
  'sort.nameShort': 'Name',
  'sort.changeShort': 'Change',
  'sort.byNameDesc': 'Sort by name (desc)',
  'sort.byRise': 'Gainers first',
  'sort.byFall': 'Losers first',
  'sort.restore': 'Back to list order',
  'sort.flip': 'Toggle ascending / descending',
  'sort.descToggle': 'Descending',
  'sort.ascToggle': 'Ascending',
  'sort.save': 'Save as custom order',
  'order.editing': 'Drag to reorder',
  'order.editHint': 'Custom order restored · click again to edit',
  'sort.rise': 'Gainers first',
  'sort.fall': 'Losers first',

  'columns.price': 'Last',
  'columns.change': 'Change',
  'columns.name': 'Name',
  'list.label': 'Stock list',
  'foot.loading': 'Updating quotes…',
  'foot.count': '{count} stocks',
  'foot.breadth': '{count} stocks · {up} up / {down} down',
  'foot.checked': 'checked {time}',
  'foot.summary': '{count} stocks · checked {time}',
  'action.more': 'More',
  'summary.title': 'Market breadth',
  'summary.up': '{count} up',
  'summary.down': '{count} down',
  'summary.flat': '{count} flat',
  'summary.empty': 'No usable quotes yet',
  'summary.label': '{up} up, {down} down, {flat} flat',
  'detail.pinned': 'Pinned',
  'action.pinShort': 'Pin',
  'action.closeDetail': 'Close details',

  'empty.title': 'Add your first stock',
  'empty.body': 'Search for a stock, or start from a common symbol.',

  'row.pinned': 'Pinned',
  'row.previousSession': 'previous session {pct}',
  'row.timeTitle': '{time} (Beijing time)',
  'row.prevClose': 'Prev close',
  'row.open': 'Open',
  'row.high': 'High',
  'row.low': 'Low',
  'row.volume': 'Volume',
  'row.amount': 'Turnover',
  'row.change': 'Change',
  'row.currency': 'Currency',
  'row.quote': 'Quote {time}',
  'row.fetched': 'Fetched {time}',
  'row.confirm': 'Remove this stock?',
  'row.confirmAll': 'Remove this stock from every group?',

  'menu.label': 'Actions for {name}',
  'menu.open': 'Open details',
  'menu.unpin': 'Unpin',
  'menu.remove': 'Remove from list',

  'status.halted': 'Halted',
  'status.cached': 'Cached',
  'status.sourceError': 'Source error',
  'status.noTrade': 'No trade',
  'status.pending': 'Pending',
  'status.closed': 'Closed',
  'status.break': 'Lunch break',
  'status.unknownTime': 'Time unknown',
  'status.stale': 'Quote stale',

  'reason.rate': 'is rate limited',
  'reason.timeout': 'timed out',
  'reason.format': 'returned unexpected data',
  'reason.network': 'failed to connect',
  'reason.unavailable': 'is unavailable',
  'reason.http': 'is unavailable',
  'reason.busy': 'is busy',

  'source.sina': 'Sina',
  'source.tencent': 'Tencent',
  'source.host': 'Quote service',

  'error.save': 'Could not save; the watchlist is unchanged.',
  'error.limit': 'The watchlist already holds {count} stocks.',

  'settings.title': 'Quote settings',
  'settings.done': 'Done',
  'settings.data': 'Watchlist data',
  'settings.export': 'Copy watchlist JSON',
  'settings.copied': 'Copied',
  'settings.import': 'Import JSON',
  'settings.importPlaceholder': 'Paste the exported JSON, or a list of codes (SH.600519, HK.00700)',
  'settings.importRun': 'Import',
  'settings.importResult': 'Added {added}, skipped {skipped}',
  'settings.importInvalid': 'Unrecognized JSON or code list.',
  'settings.importEmpty': 'Nothing new to import.',
  'settings.exportFallback': 'Could not write the clipboard; the text is in the box below.',
  'settings.disclaimer': 'Quotes are for personal reference only and are not investment advice.',
  'settings.stats': 'This client',
  'settings.statsValue': 'Opened {opened} · refreshed {refreshes} · failed {failures}',

  'batch.enter': 'Batch remove stocks',
  'batch.title': 'Batch remove stocks',
  'batch.count': '{count} selected',
  'batch.all': 'Select all',
  'batch.none': 'Clear selection',
  'batch.delete': 'Remove selected',
  'batch.confirm': 'Remove {count} stocks from the watchlist?',
  'batch.confirmNote': 'They will be removed from every group and from the composer pins.',
  'batch.confirmYes': 'Remove',
  'batch.tip': 'Click stocks to select them',
}

const DICTS = { zh, en }
let dictionary = zh
let version = 0
const listeners = new Set()

function notify() {
  version += 1
  for (const listener of [...listeners]) {
    try { listener() } catch { /* a broken subscriber must not block the rest */ }
  }
}

/**
 * Locale revision store: components subscribe through
 * `React.useSyncExternalStore(strings.subscribe, strings.version)` so a
 * language switch repaints without re-registering the plugin.
 */
export const strings = {
  subscribe(listener) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
  version: () => version,
}

/** Translate one key; `{name}` placeholders come from `vars`. */
export function t(key, vars) {
  const text = dictionary[key] ?? zh[key] ?? key
  if (!vars) return text
  return text.replace(/\{(\w+)\}/g, (match, name) => Object.hasOwn(vars, name) ? String(vars[name]) : match)
}

function localeId(ctx) {
  try {
    const id = ctx?.locale?.getLocale?.()?.id
    if (typeof id === 'string' && id) return id
  } catch {
    // The locale service is optional; fall through to the browser preference.
  }
  const tag = globalThis.navigator?.language
  return typeof tag === 'string' ? tag : 'zh'
}

function apply(ctx) {
  const next = localeId(ctx).toLowerCase().startsWith('zh') ? zh : en
  if (next === dictionary) return
  dictionary = next
  notify()
}

/** Install the current locale and follow changes. Returns its disposer. */
export function installStrings(ctx) {
  apply(ctx)
  try {
    const off = ctx?.locale?.subscribe?.(() => apply(ctx))
    if (typeof off === 'function') return off
  } catch {
    // No locale service in this composition: keep the detected dictionary.
  }
  return () => {}
}
