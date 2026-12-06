/**
 * Бизнес-слой: погода. Валидирует ввод и делегирует получение данных слою данных.
 */
import { ValidationError } from '../shared/errors.mjs';

const MAX_CITY_LENGTH = 100;

export function createWeatherService({ weatherClient }) {
  return {
    /** @returns {Promise<import('./models.mjs').Weather>} */
    async getCurrentWeather(cityInput) {
      const city = (cityInput ?? '').trim().replace(/\s+/g, ' ');
      if (!city) {
        throw new ValidationError('Укажите город, например: /weather Москва');
      }
      if (city.length > MAX_CITY_LENGTH) {
        throw new ValidationError('Слишком длинное название города.');
      }
      return weatherClient.getCurrent(city);
    },
  };
}
