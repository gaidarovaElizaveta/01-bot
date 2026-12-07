/**
 * UC-1 showHelp — команда /start (/help): приветствие и примеры команд.
 * Бизнес-правил нет; юзкейс есть, чтобы у каждой команды был свой.
 */
import { startPresenter } from '../presentation/telegram/presenters/startPresenter.mjs';
import { textReply } from './reply.mjs';

export function createShowHelp() {
  /** @param {{ firstName?: string }} input @returns {Promise<import('./reply.mjs').Reply>} */
  return async function showHelp({ firstName } = {}) {
    return textReply(startPresenter.greeting(firstName));
  };
}
