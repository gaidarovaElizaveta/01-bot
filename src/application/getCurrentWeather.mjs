/**
 * UC-2 getCurrentWeather — команда /weather <город>.
 * Правила: город не пустой, не длиннее 100 символов.
 */
import { ErrorCode, ValidationError } from '../shared/errors.mjs';
import { weatherPresenter } from '../presentation/telegram/presenters/weatherPresenter.mjs';
import { presentErrors, textReply } from './reply.mjs';

const MAX_CITY_LENGTH = 100;

/**
 * @param {object} deps
 * @param {{ getCurrent(city: string): Promise<import('../shared/models.mjs').Weather> }} deps.weatherClient
 * @param {{ warn: Function }} deps.logger
 */
export function createGetCurrentWeather({ weatherClient, logger }) {
  /** @param {{ city: string }} input @returns {Promise<import('./reply.mjs').Reply>} */
  return function getCurrentWeather({ city = '' }) {
    return presentErrors(
      async () => {
        if (!city) throw new ValidationError(ErrorCode.CITY_REQUIRED);
        if (city.length > MAX_CITY_LENGTH) throw new ValidationError(ErrorCode.CITY_TOO_LONG);
        return textReply(weatherPresenter.weather(await weatherClient.getCurrent(city)));
      },
      weatherPresenter,
      logger,
    );
  };
}
