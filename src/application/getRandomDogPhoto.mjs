/**
 * UC-6 getRandomDogPhoto — команда /dog (аргументы игнорируются).
 * Правило: в чат уходит только https-ссылка на картинку Dog CEO (images.dog.ceo).
 * Если ответ сервиса подменён, чужая ссылка в чат не попадёт.
 * Отправку фото (sendPhoto) и её ошибку обрабатывает presentation.
 */
import { ErrorCode, ExternalServiceError } from '../shared/errors.mjs';
import { dogPresenter } from '../presentation/telegram/presenters/dogPresenter.mjs';
import { photoReply, presentErrors } from './reply.mjs';

const ALLOWED_HOST = 'images.dog.ceo';

function checkUrl(raw) {
  let url = null;
  try {
    url = new URL(raw);
  } catch {
    // ниже — ошибка
  }
  if (url?.protocol !== 'https:' || url.hostname !== ALLOWED_HOST) {
    throw new ExternalServiceError(ErrorCode.DOG_UNAVAILABLE, {
      details: `Dog CEO: недопустимая ссылка ${String(raw).slice(0, 200)}`,
    });
  }
  return url.href;
}

/**
 * @param {object} deps
 * @param {{ getRandomImage(): Promise<string> }} deps.dogClient
 * @param {{ warn: Function }} deps.logger
 */
export function createGetRandomDogPhoto({ dogClient, logger }) {
  /** @returns {Promise<import('./reply.mjs').Reply>} */
  return function getRandomDogPhoto() {
    return presentErrors(async () => photoReply(checkUrl(await dogClient.getRandomImage())), dogPresenter, logger);
  };
}
