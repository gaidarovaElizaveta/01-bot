/**
 * Модели, которые адаптеры отдают юзкейсам, а юзкейсы — presenter'ам.
 * Только JSDoc-типы: так их могут описывать все слои, не нарушая правило зависимостей.
 */

/**
 * Текущая погода (уже без формата WeatherAPI).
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
 */

/**
 * Шутка.
 * @typedef {object} Joke
 * @property {string} category  "Programming"
 * @property {string[]} parts   одна часть — [текст]; две — [завязка, развязка]
 */

export {};
