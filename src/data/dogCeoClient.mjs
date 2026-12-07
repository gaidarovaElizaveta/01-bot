/**
 * Слой данных: Dog CEO (случайные фото собак, без ключа).
 * Документация: https://dog.ceo/dog-api/documentation/random
 */
import { ExternalServiceError } from '../shared/errors.mjs';
import { requestJson } from './httpClient.mjs';

export const DOG_SERVICE_UNAVAILABLE = 'Сервис с фото собак сейчас недоступен, попробуй позже.';

export function createDogCeoClient({ baseUrl, timeoutMs }) {
  return {
    /** @returns {Promise<string>} адрес картинки, напр. https://images.dog.ceo/breeds/…/x.jpg */
    async getRandomImage() {
      let dto;
      try {
        dto = await requestJson(new URL(`${baseUrl}/breeds/image/random`), { timeoutMs });
      } catch (err) {
        throw new ExternalServiceError(DOG_SERVICE_UNAVAILABLE, {
          cause: err,
          details: `Dog CEO: ${err.data?.message ?? err.message}`,
        });
      }
      if (dto?.status !== 'success' || typeof dto.message !== 'string') {
        throw new ExternalServiceError(DOG_SERVICE_UNAVAILABLE, { details: 'Dog CEO: неожиданный формат ответа' });
      }
      return dto.message;
    },
  };
}
