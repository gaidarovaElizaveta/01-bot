/**
 * Бизнес-слой: погода.
 *
 * Юзкейс UC-2 getCurrentWeather — команда /weather <город>.
 * Правила: город не пустой, не длиннее 100 символов.
 */
import { ValidationError } from '../shared/errors.mjs';

const MAX_CITY_LENGTH = 100;

/**
 * @param {{ weatherClient: { getCurrent(city: string): Promise<import('../data/weatherApiClient.mjs').Weather> } }} deps
 */
export function createWeatherUseCases({ weatherClient }) {
  /** UC-2: текущая погода в городе. */
  async function getCurrentWeather({ city: rawCity }) {
    const city = (rawCity ?? '').trim().replace(/\s+/g, ' ');
    if (!city) throw new ValidationError('Укажите город, например: /weather Москва');
    if (city.length > MAX_CITY_LENGTH) throw new ValidationError('Слишком длинное название города.');
    return weatherClient.getCurrent(city);
  }

  return { getCurrentWeather };
}
