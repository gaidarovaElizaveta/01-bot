/**
 * Справочник поддерживаемых валют — общий для UC-3 и UC-4.
 * Кешируется на 12 часов: список валют ЕЦБ меняется редко.
 */
const CATALOG_TTL_MS = 12 * 60 * 60 * 1000;

/** @param {{ ratesClient: { getCurrencies(): Promise<Record<string, string>> }, now?: () => number }} deps */
export function createCurrencyCatalog({ ratesClient, now = Date.now }) {
  let catalog = null; // { codes: Set<string>, expiresAt: number }

  return {
    /** @returns {Promise<Set<string>>} */
    async supportedCodes() {
      if (!catalog || catalog.expiresAt < now()) {
        const currencies = await ratesClient.getCurrencies();
        catalog = { codes: new Set(Object.keys(currencies)), expiresAt: now() + CATALOG_TTL_MS };
      }
      return catalog.codes;
    },
  };
}
