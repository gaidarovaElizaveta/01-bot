/**
 * Слой данных: Frankfurter (курсы ЕЦБ, без ключа).
 * Документация: https://frankfurter.dev/
 */
import { ExternalServiceError } from '../shared/errors.mjs';
import { requestJson } from './httpClient.mjs';

const BASE_URL = 'https://api.frankfurter.dev/v1';

export function createFrankfurterClient({ timeoutMs }) {
  async function get(path, params) {
    const url = new URL(`${BASE_URL}${path}`);
    if (params) url.search = new URLSearchParams(params);
    try {
      return await requestJson(url, { timeoutMs });
    } catch (err) {
      throw new ExternalServiceError('Сервис курсов валют сейчас недоступен, попробуйте позже.', {
        cause: err,
        details: `Frankfurter: ${err.data?.message ?? err.message}`,
      });
    }
  }

  return {
    /** @returns {Promise<Record<string, string>>} код → название, напр. { USD: 'United States Dollar' } */
    getCurrencies() {
      return get('/currencies');
    },

    /** @returns {Promise<{ base: string, date: string, rates: Record<string, number> }>} */
    async getLatestRates(base, symbols) {
      const { date, rates } = await get('/latest', { base, symbols: symbols.join(',') });
      return { base, date, rates };
    },
  };
}
