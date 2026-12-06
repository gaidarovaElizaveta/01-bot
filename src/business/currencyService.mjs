/**
 * Бизнес-слой: конвертация валют.
 * Правила: сумма > 0, коды ISO 4217 из списка, который поддерживает Frankfurter.
 * Список валют кешируется — он меняется крайне редко.
 */
import { NotFoundError, ValidationError } from '../shared/errors.mjs';

const MAX_AMOUNT = 1e12;
const CURRENCIES_TTL_MS = 12 * 60 * 60 * 1000;
const DEFAULT_TARGETS = ['USD', 'EUR', 'GBP', 'CNY', 'JPY', 'CHF'];
const MAX_DEFAULT_TARGETS = 5;

export function createCurrencyService({ ratesClient, now = Date.now }) {
  let currencyCache = null; // { codes: Set<string>, expiresAt: number }

  async function getSupportedCurrencies() {
    if (!currencyCache || currencyCache.expiresAt < now()) {
      const currencies = await ratesClient.getCurrencies();
      currencyCache = { codes: new Set(Object.keys(currencies)), expiresAt: now() + CURRENCIES_TTL_MS };
    }
    return currencyCache.codes;
  }

  function parseAmount(raw) {
    const amount = Number(String(raw ?? '').replace(',', '.'));
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new ValidationError('Сумма должна быть положительным числом, например: /convert 100 USD EUR');
    }
    if (amount > MAX_AMOUNT) {
      throw new ValidationError('Слишком большая сумма.');
    }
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

  return {
    /**
     * @param {{ amount: string|number, from: string, to?: string }} input
     * @returns {Promise<import('./models.mjs').Conversion>}
     */
    async convert({ amount: rawAmount, from: rawFrom, to: rawTo }) {
      const amount = parseAmount(rawAmount);
      const supported = await getSupportedCurrencies();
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
    },

    async listCurrencies() {
      return [...(await getSupportedCurrencies())].sort();
    },
  };
}
