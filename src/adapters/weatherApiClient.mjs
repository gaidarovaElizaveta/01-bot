/**
 * Адаптер: WeatherAPI.com.
 * Знает формат внешнего API и переводит его в модель Weather.
 * Документация: https://www.weatherapi.com/docs/
 */
import { ErrorCode, ExternalServiceError, NotFoundError } from '../shared/errors.mjs';
import { HttpError, requestJson } from './httpClient.mjs';

const BASE_URL = 'https://api.weatherapi.com/v1';

/** @typedef {import('../shared/models.mjs').Weather} Weather */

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
          throw new NotFoundError(ErrorCode.CITY_NOT_FOUND, { data: { city: query }, cause: err });
        }
        const apiMessage = err.data?.error?.message;
        throw new ExternalServiceError(ErrorCode.WEATHER_UNAVAILABLE, {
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
