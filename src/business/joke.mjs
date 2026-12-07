/**
 * Бизнес-слой: шутки.
 *
 * Юзкейс UC-5 getJoke — команда /joke [категория].
 * Правила:
 *   - категория — не больше одного слова; лишние слова → «не понял запрос» (ТЗ 03-joke, FR-2.5);
 *   - без категории — шутка из любой (Any);
 *   - категория — только латинские буквы: она попадает в путь URL JokeAPI,
 *     поэтому всё остальное отсекаем здесь, не обращаясь к сервису;
 *   - список категорий не храним: регистр и допустимость проверяет JokeAPI.
 */
import { NotFoundError, ValidationError } from '../shared/errors.mjs';

const CATEGORY_RE = /^[A-Za-z]{1,20}$/;
const MAX_SHOWN = 40;

/**
 * @param {{ jokeClient: { getRandom(category: string): Promise<import('../data/jokeApiClient.mjs').Joke> } }} deps
 */
export function createJokeUseCases({ jokeClient }) {
  /** UC-5: случайная безопасная шутка, при желании из категории. */
  async function getJoke({ category: raw = '' } = {}) {
    const words = raw.trim().split(/\s+/).filter(Boolean);
    if (words.length > 1) throw new ValidationError('Не понял запрос.', { icon: '🤔' });

    const [category = 'Any'] = words;
    if (!CATEGORY_RE.test(category)) {
      const shown = category.length > MAX_SHOWN ? `${category.slice(0, MAX_SHOWN)}…` : category;
      throw new NotFoundError(`Не нашёл шуток в категории «${shown}».`, { icon: '❌' });
    }
    return jokeClient.getRandom(category);
  }

  return { getJoke };
}
