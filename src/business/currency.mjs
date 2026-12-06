/**
 * Бизнес-слой: валюты.
 *
 * Юзкейсы:
 *   UC-3 convertCurrency — /convert <сумма> <из> [в]
 *   UC-4 listCurrencies  — /convert без аргументов
 *
 * Правила: сумма > 0 и ≤ 10¹²; коды — 3 буквы и есть в справочнике Frankfurter.
 * Без целевой валюты считаем курс к нескольким популярным.
 * Справочник валют общий для обоих юзкейсов и кешируется на 12 часов.
 */
import { NotFoundError, ValidationError } from '../shared/errors.mjs';

const MAX_AMOUNT = 1e12;
const DEFAULT_TARGETS = ['USD', 'EUR', 'GBP', 'CNY', 'JPY', 'CHF'];
const MAX_DEFAULT_TARGETS = 5;
const CATALOG_TTL_MS = 12 * 60 * 60 * 1000;

/**
 * @typedef {object} Conversion
 * @property {number} amount
 * @property {string} from          ISO 4217, напр. "USD"
 * @property {string|null} date     дата курса ЕЦБ, "2026-12-03"
 * @property {{ currency: string, rate: number, value: number }[]} results
 */

function parseAmount(raw) {
  const amount = Number(String(raw ?? '').replace(',', '.'));
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new ValidationError('Сумма должна быть положительным числом, например: /convert 100 USD EUR');
  }
  if (amount > MAX_AMOUNT) throw new ValidationError('Слишком большая сумма.');
  return amount;
}

function parseCurrency(raw, supported) {
  const code = String(raw ?? '').trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(code)) {
    throw new ValidationError(`«${raw}» не похоже на код валюты. Используйте трёхбуквенный код: USD, EUR, GBP…`);
  }
  if (!supported.has(code)) {
    throw new NotFoundError(`Валюта ${code} не поддерживается. Отправьте /convert без аргументов — покажу список.`);
  }
  return code;
}

export function createCurrencyUseCases({ ratesClient, now = Date.now }) {
  let catalog = null; // { codes: Set<string>, expiresAt: number }

  async function getSupportedCodes() {
    if (!catalog || catalog.expiresAt < now()) {
      const currencies = await ratesClient.getCurrencies();
      catalog = { codes: new Set(Object.keys(currencies)), expiresAt: now() + CATALOG_TTL_MS };
    }
    return catalog.codes;
  }

  /**
   * UC-3: пересчитать сумму в другую валюту (или в несколько популярных).
   * @param {{ amount: string|number, from: string, to?: string }} input
   * @returns {Promise<Conversion>}
   */
  async function convertCurrency({ amount: rawAmount, from: rawFrom, to: rawTo }) {
    const amount = parseAmount(rawAmount);
    const supported = await getSupportedCodes();
    const from = parseCurrency(rawFrom, supported);
    const to = rawTo ? parseCurrency(rawTo, supported) : null;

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

  /** UC-4: коды поддерживаемых валют по алфавиту. */
  async function listCurrencies() {
    return [...(await getSupportedCodes())].sort();
  }

  return { convertCurrency, listCurrencies };
}
