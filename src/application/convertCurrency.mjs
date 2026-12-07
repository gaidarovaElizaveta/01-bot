/**
 * UC-3 convertCurrency — команда /convert <сумма> <из> [в].
 * Правила: сумма > 0 и ≤ 10¹²; коды — 3 буквы и есть в справочнике Frankfurter.
 * Без целевой валюты — курс к нескольким популярным.
 */
import { ErrorCode, NotFoundError, ValidationError } from '../shared/errors.mjs';
import { convertPresenter } from '../presentation/telegram/presenters/convertPresenter.mjs';
import { presentErrors, textReply } from './reply.mjs';

const MAX_AMOUNT = 1e12;
const DEFAULT_TARGETS = ['USD', 'EUR', 'GBP', 'CNY', 'JPY', 'CHF'];
const MAX_DEFAULT_TARGETS = 5;

/**
 * @typedef {object} Conversion
 * @property {number} amount
 * @property {string} from          ISO 4217, напр. "USD"
 * @property {string|null} date     дата курса ЕЦБ, "2026-12-03"
 * @property {{ currency: string, rate: number, value: number }[]} results
 */

function checkAmount(amount) {
  if (!Number.isFinite(amount) || amount <= 0) throw new ValidationError(ErrorCode.AMOUNT_INVALID);
  if (amount > MAX_AMOUNT) throw new ValidationError(ErrorCode.AMOUNT_TOO_LARGE);
}

function checkCurrency(raw, supported) {
  const code = String(raw ?? '').trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(code)) throw new ValidationError(ErrorCode.CURRENCY_CODE_INVALID, { data: { raw: raw ?? '' } });
  if (!supported.has(code)) throw new NotFoundError(ErrorCode.CURRENCY_NOT_SUPPORTED, { data: { code } });
  return code;
}

/**
 * @param {object} deps
 * @param {{ getLatestRates(base: string, symbols: string[]): Promise<{ date: string, rates: Record<string, number> }> }} deps.ratesClient
 * @param {{ supportedCodes(): Promise<Set<string>> }} deps.catalog
 * @param {{ warn: Function }} deps.logger
 */
export function createConvertCurrency({ ratesClient, catalog, logger }) {
  /**
   * @param {{ amount: number, from: string, to?: string|null }} input  сумма уже разобрана в presentation
   * @returns {Promise<import('./reply.mjs').Reply>}
   */
  return function convertCurrency({ amount, from: rawFrom, to: rawTo }) {
    return presentErrors(
      async () => {
        checkAmount(amount);
        const supported = await catalog.supportedCodes();
        const from = checkCurrency(rawFrom, supported);
        const to = rawTo ? checkCurrency(rawTo, supported) : null;
        return textReply(convertPresenter.conversion(await convert({ amount, from, to, supported })));
      },
      convertPresenter,
      logger,
    );
  };

  /** @returns {Promise<Conversion>} */
  async function convert({ amount, from, to, supported }) {
    const targets = to
      ? [to]
      : DEFAULT_TARGETS.filter((c) => c !== from && supported.has(c)).slice(0, MAX_DEFAULT_TARGETS);

    if (targets.length === 1 && targets[0] === from) {
      return { amount, from, date: null, results: [{ currency: from, rate: 1, value: amount }] };
    }

    const { date, rates } = await ratesClient.getLatestRates(from, targets);
    return {
      amount,
      from,
      date,
      results: targets
        .filter((c) => typeof rates[c] === 'number')
        .map((currency) => ({ currency, rate: rates[currency], value: amount * rates[currency] })),
    };
  }
}
