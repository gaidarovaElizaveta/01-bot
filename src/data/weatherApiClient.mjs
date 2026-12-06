/**
 * Слой данных: WeatherAPI.com.
 * Знает формат внешнего API и переводит его в модель Weather.
 * Документация: https://www.weatherapi.com/docs/
 */
import { ExternalServiceError, NotFoundError } from '../shared/errors.mjs';
import { HttpError, requestJson } from './httpClient.mjs';

const BASE_URL = 'https://api.weatherapi.com/v1';

/**
 * Модель погоды, которую клиент отдаёт наверх (уже без формата WeatherAPI).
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

// Коды ошибок WeatherAPI: https://www.weatherapi.com/docs/#intro-error-codes
const LOCATION_NOT_FOUND = 1006;

export function createWeatherApiClient({ apiKey, timeoutMs }) {
  return {
    /** @returns {Promise<Weather>} */
    async getCurrent(query) {
      const url = new URL(`${BASE_URL}/current.json`);
      url.search = new URLSearchParams({ key: apiKey, q: query, lang: 'ru', aqi: 'no' });

      let dto;
      try {
        dto = await requestJson(url, { timeoutMs });
      } catch (err) {
        if (err instanceof HttpError && err.data?.error?.code === LOCATION_NOT_FOUND) {
          throw new NotFoundError(`Город «${query}» не найден.`, { cause: err });
        }
        const apiMessage = err.data?.error?.message;
        throw new ExternalServiceError('Сервис погоды сейчас недоступен, попробуйте позже.', {
          cause: err,
          details: `WeatherAPI: ${apiMessage ?? err.message}`,
        });
      }

      return toWeather(dto);
    },
  };
}

function toWeather({ location, current }) {
  return {
    city: location.name,
    region: location.region,
    country: location.country,
    localTime: location.localtime,
    temperatureC: current.temp_c,
    feelsLikeC: current.feelslike_c,
    condition: current.condition?.text ?? '',
    humidity: current.humidity,
    windKph: current.wind_kph,
    pressureMb: current.pressure_mb,
  };
}
