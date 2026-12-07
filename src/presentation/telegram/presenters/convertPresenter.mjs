/**
 * Presenter команды /convert — UC-3 (конвертация) и UC-4 (список валют).
 * Только возвращает строки (parse_mode: HTML).
 */
import { ErrorCode } from '../../../shared/errors.mjs';
import { escapeHtml } from '../html.mjs';
import { formatNumber } from './numbers.mjs';

export const convertPresenter = {
  /** UC-3. @param {import('../../../application/convertCurrency.mjs').Conversion} c */
  conversion(c) {
    const lines = c.results.map(
      (r) =>
        `<b>${formatNumber(r.value)} ${r.currency}</b>  <i>(1 ${c.from} = ${formatNumber(r.rate, 4)} ${r.currency})</i>`,
    );
    return [
      `💱 ${formatNumber(c.amount)} ${c.from} =`,
      ...lines,
      ...(c.date ? ['', `Курс ЕЦБ на ${escapeHtml(c.date)}`] : []),
    ].join('\n');
  },

  /** UC-4. @param {string[]} codes */
  currencyList(codes) {
    return [
      'Формат: <code>/convert сумма ИЗ [В]</code>',
      'например: <code>/convert 100 USD EUR</code>',
      'Без второй валюты покажу курс к нескольким популярным.',
      '',
      `Поддерживаемые валюты: ${codes.map(escapeHtml).join(', ')}`,
    ].join('\n');
  },

  /** @param {import('../../../shared/errors.mjs').AppError} err */
  error(err) {
    switch (err.code) {
      case ErrorCode.AMOUNT_INVALID:
        return '⚠️ Сумма должна быть положительным числом, например: /convert 100 USD EUR';
      case ErrorCode.AMOUNT_TOO_LARGE:
        return '⚠️ Слишком большая сумма.';
      case ErrorCode.CURRENCY_CODE_INVALID:
        return `⚠️ «${escapeHtml(err.data.raw)}» не похоже на код валюты. Используй трёхбуквенный код: USD, EUR, GBP…`;
      case ErrorCode.CURRENCY_NOT_SUPPORTED:
        return `⚠️ Валюта ${escapeHtml(err.data.code)} не поддерживается. Отправь /convert без аргументов — покажу список.`;
      default:
        return '⚠️ Сервис курсов валют сейчас недоступен, попробуй позже.';
    }
  },
};
