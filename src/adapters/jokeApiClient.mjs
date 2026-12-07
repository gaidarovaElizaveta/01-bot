/**
 * Адаптер: JokeAPI (шутки, без ключа).
 * Знает формат внешнего API и переводит его в модель Joke.
 * Документация: https://v2.jokeapi.dev/
 */
import { ErrorCode, ExternalServiceError, NotFoundError } from '../shared/errors.mjs';
import { HttpError, requestJson } from './httpClient.mjs';

/** @typedef {import('../shared/models.mjs').Joke} Joke */

// JokeAPI отвечает этим кодом (HTTP 400, error: true) и на неизвестную категорию,
// и на категорию, где нет шуток под safe-mode. Для пользователя это «не нашёл шуток».
const NO_MATCHING_JOKE = 106;

export function createJokeApiClient({ baseUrl, timeoutMs }) {
  return {
    /**
     * Случайная безопасная шутка. Регистр категории JokeAPI не важен.
     * @param {string} category  "Any" или название категории (только латинские буквы — проверяет application)
     * @returns {Promise<Joke>}
     */
    async getRandom(category) {
      const url = new URL(`${baseUrl}/joke/${encodeURIComponent(category)}`);
      url.search = 'safe-mode';

      let dto;
      try {
        dto = await requestJson(url, { timeoutMs });
      } catch (err) {
        if (err instanceof HttpError && err.data?.code === NO_MATCHING_JOKE) throw notFound(category, err);
        throw unavailable(err.data?.message ?? err.message, err);
      }

      if (dto?.error === true) {
        if (dto.code === NO_MATCHING_JOKE) throw notFound(category);
        throw unavailable(dto.message ?? 'error: true');
      }
      return toJoke(dto);
    },
  };
}

function toJoke(dto) {
  const isText = (v) => typeof v === 'string' && v.trim() !== '';
  if (dto?.type === 'single' && isText(dto.joke)) {
    return { category: dto.category, parts: [dto.joke.trim()] };
  }
  if (dto?.type === 'twopart' && isText(dto.setup) && isText(dto.delivery)) {
    return { category: dto.category, parts: [dto.setup.trim(), dto.delivery.trim()] };
  }
  throw new ExternalServiceError(ErrorCode.JOKE_UNAVAILABLE, { details: 'JokeAPI: неожиданный формат ответа' });
}

function notFound(category, cause) {
  return new NotFoundError(ErrorCode.JOKE_NOT_FOUND, { data: { category }, cause });
}

function unavailable(details, cause) {
  return new ExternalServiceError(ErrorCode.JOKE_UNAVAILABLE, { cause, details: `JokeAPI: ${details}` });
}
