import { displayValue } from '../shared/model.js'
import { fullClock } from '../shared/time.js'
import { t } from './strings.js'

/** Group display name, falling back to the localized default label. */
export const groupLabel = group => group?.name || t('group.default')
export const fullTime = fullClock
export const currency = id => id.startsWith('HK.') ? 'HKD' : 'CNY'
export const priceText = value => displayValue(value, { decimals: Number.isFinite(value) && Math.round(value * 100) !== value * 100 && Math.abs(value * 100 - Math.round(value * 100)) > 1e-6 ? 3 : 2 })

const SOURCE_KEYS = { sina: 'source.sina', tencent: 'source.tencent', host: 'source.host' }
const REASON_KEYS = {
  rate: 'reason.rate', timeout: 'reason.timeout', format: 'reason.format', network: 'reason.network',
  unavailable: 'reason.unavailable', http: 'reason.http', busy: 'reason.busy',
}
export const sourceName = provider => SOURCE_KEYS[provider] ? t(SOURCE_KEYS[provider]) : provider
export const reasonText = code => REASON_KEYS[code] ? t(REASON_KEYS[code]) : code
