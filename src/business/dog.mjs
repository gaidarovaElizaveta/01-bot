/**
 * Бизнес-слой: фото собак.
 *
 * Юзкейс UC-6 getRandomDogPhoto — команда /dog (аргументы игнорируются).
 * Правило: отдаём наверх только https-ссылку на картинку Dog CEO (images.dog.ceo).
 * Если ответ сервиса подменён, чужая ссылка в чат не попадёт.
 */
import { ExternalServiceError } from '../shared/errors.mjs';
import { DOG_SERVICE_UNAVAILABLE } from '../data/dogCeoClient.mjs';

const ALLOWED_HOST = 'images.dog.ceo';

/**
 * @typedef {object} DogPhoto
 * @property {string} url
 */

/** @param {{ dogClient: { getRandomImage(): Promise<string> } }} deps */
export function createDogUseCases({ dogClient }) {
  /** UC-6: случайное фото собаки. @returns {Promise<DogPhoto>} */
  async function getRandomDogPhoto() {
    const raw = await dogClient.getRandomImage();
    let url;
    try {
      url = new URL(raw);
    } catch {
      url = null;
    }
    if (url?.protocol !== 'https:' || url.hostname !== ALLOWED_HOST) {
      throw new ExternalServiceError(DOG_SERVICE_UNAVAILABLE, { details: `Dog CEO: недопустимая ссылка ${String(raw).slice(0, 200)}` });
    }
    return { url: url.href };
  }

  return { getRandomDogPhoto };
}
