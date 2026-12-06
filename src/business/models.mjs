/**
 * Доменные модели (только типы, JSDoc). Не зависят ни от Telegram, ни от внешних API.
 *
 * @typedef {object} Weather
 * @property {string} city
 * @property {string} region
 * @property {string} country
 * @property {string} localTime     "2026-12-04 17:00" — местное время города
 * @property {number} temperatureC
 * @property {number} feelsLikeC
 * @property {string} condition     "Облачно"
 * @property {number} humidity      %
 * @property {number} windKph
 * @property {number} pressureMb
 *
 * @typedef {object} Conversion
 * @property {number} amount
 * @property {string} from          ISO 4217, напр. "USD"
 * @property {string} date          дата курса ЕЦБ, "2026-12-03"
 * @property {{ currency: string, rate: number, value: number }[]} results
 */
export {};
