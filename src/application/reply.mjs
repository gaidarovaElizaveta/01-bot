/**
 * Ответ юзкейса — то, что контроллер отправит в Telegram.
 *
 * @typedef {{ text: string } | { photo: string }} Reply
 *   text  — HTML-текст, уже собранный presenter'ом;
 *   photo — https-ссылка на картинку, отправляется через sendPhoto без подписи.
 */
import { AppError, ExternalServiceError } from '../shared/errors.mjs';

/** @returns {Reply} */
export const textReply = (text) => ({ text });

/** @returns {Reply} */
export const photoReply = (url) => ({ photo: url });

/**
 * Выполняет юзкейс и превращает ожидаемые ошибки (AppError) в текст через presenter команды.
 * Сбои внешних сервисов пишутся в лог; непредвиденные ошибки летят дальше, в контроллер.
 *
 * @param {() => Promise<Reply>} run
 * @param {{ error(err: AppError): string }} presenter
 * @param {{ warn: Function }} logger
 * @returns {Promise<Reply>}
 */
export async function presentErrors(run, presenter, logger) {
  try {
    return await run();
  } catch (err) {
    if (!(err instanceof AppError)) throw err;
    if (err instanceof ExternalServiceError) logger.warn(err);
    return textReply(presenter.error(err));
  }
}
