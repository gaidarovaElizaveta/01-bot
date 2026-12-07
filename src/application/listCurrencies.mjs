/**
 * UC-4 listCurrencies — команда /convert без аргументов: формат команды и коды валют.
 */
import { convertPresenter } from '../presentation/telegram/presenters/convertPresenter.mjs';
import { presentErrors, textReply } from './reply.mjs';

/**
 * @param {object} deps
 * @param {{ supportedCodes(): Promise<Set<string>> }} deps.catalog
 * @param {{ warn: Function }} deps.logger
 */
export function createListCurrencies({ catalog, logger }) {
  /** @returns {Promise<import('./reply.mjs').Reply>} */
  return function listCurrencies() {
    return presentErrors(
      async () => textReply(convertPresenter.currencyList([...(await catalog.supportedCodes())].sort())),
      convertPresenter,
      logger,
    );
  };
}
