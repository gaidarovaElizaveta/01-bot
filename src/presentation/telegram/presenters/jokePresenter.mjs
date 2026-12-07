/**
 * Presenter команды /joke — UC-5. Только возвращает строки (parse_mode: HTML).
 */
import { ErrorCode } from '../../../shared/errors.mjs';
import { escapeHtml } from '../html.mjs';

const FORMAT_HINT = ['Формат: /joke или /joke &lt;категория&gt;', 'Например: /joke programming'].join('\n');

export const jokePresenter = {
  /**
   * Одна часть — текст; две — завязка, пустая строка, развязка. Текст не переводим.
   * @param {import('../../../shared/models.mjs').Joke} joke
   */
  joke(joke) {
    return `😄 ${joke.parts.map(escapeHtml).join('\n\n')}`;
  },

  /** Лишние слова после категории (ТЗ 03-joke, FR-2.5). */
  badRequest() {
    return `🤔 Не понял запрос.\n${FORMAT_HINT}`;
  },

  /** @param {import('../../../shared/errors.mjs').AppError} err */
  error(err) {
    if (err.code === ErrorCode.JOKE_NOT_FOUND) {
      return `❌ Не нашёл шуток в категории «${escapeHtml(err.data.category)}».\n${FORMAT_HINT}`;
    }
    return '⚠️ Сервис шуток сейчас недоступен, попробуй позже.';
  },
};
