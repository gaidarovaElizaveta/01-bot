/**
 * UC-5 getJoke — команда /joke [категория].
 * Правила:
 *   - без категории — шутка из любой (Any);
 *   - категория — только латинские буквы (до 20): она попадает в путь URL JokeAPI,
 *     поэтому всё остальное отсекаем здесь, не обращаясь к сервису;
 *   - список категорий не храним: регистр и допустимость проверяет JokeAPI.
 * «Не больше одного слова» проверяет разбор команды в presentation.
 */
import { ErrorCode, NotFoundError } from '../shared/errors.mjs';
import { jokePresenter } from '../presentation/telegram/presenters/jokePresenter.mjs';
import { presentErrors, textReply } from './reply.mjs';

const CATEGORY_RE = /^[A-Za-z]{1,20}$/;
const MAX_SHOWN = 40;

/**
 * @param {object} deps
 * @param {{ getRandom(category: string): Promise<import('../shared/models.mjs').Joke> }} deps.jokeClient
 * @param {{ warn: Function }} deps.logger
 */
export function createGetJoke({ jokeClient, logger }) {
  /** @param {{ category?: string|null }} input @returns {Promise<import('./reply.mjs').Reply>} */
  return function getJoke({ category } = {}) {
    return presentErrors(
      async () => {
        const name = category || 'Any';
        if (!CATEGORY_RE.test(name)) {
          const shown = name.length > MAX_SHOWN ? `${name.slice(0, MAX_SHOWN)}…` : name;
          throw new NotFoundError(ErrorCode.JOKE_NOT_FOUND, { data: { category: shown } });
        }
        return textReply(jokePresenter.joke(await jokeClient.getRandom(name)));
      },
      jokePresenter,
      logger,
    );
  };
}
