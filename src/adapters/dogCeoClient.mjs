/**
 * Адаптер: Dog CEO (случайные фото собак, без ключа).
 * Документация: https://dog.ceo/dog-api/documentation/random
 */
import { ErrorCode, ExternalServiceError } from '../shared/errors.mjs';
import { requestJson } from './httpClient.mjs';

export function createDogCeoClient({ baseUrl, timeoutMs }) {
  return {
    /** @returns {Promise<string>} адрес картинки, напр. https://images.dog.ceo/breeds/…/x.jpg */
    async getRandomImage() {
      let dto;
      try {
        dto = await requestJson(new URL(`${baseUrl}/breeds/image/random`), { timeoutMs });
      } catch (err) {
        throw new ExternalServiceError(ErrorCode.DOG_UNAVAILABLE, {
          cause: err,
          details: `Dog CEO: ${err.data?.message ?? err.message}`,
        });
      }
      if (dto?.status !== 'success' || typeof dto.message !== 'string') {
        throw new ExternalServiceError(ErrorCode.DOG_UNAVAILABLE, { details: 'Dog CEO: неожиданный формат ответа' });
      }
      return dto.message;
    },
  };
}
