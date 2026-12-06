/**
 * Hono-middleware: пропускает дальше только запросы, подписанные Telegram.
 * Сама логика проверки — в security.mjs (чистые функции), здесь только
 * извлечение данных из запроса и ответ при отказе.
 */
import { createMiddleware } from 'hono/factory';
import { SECRET_HEADER, verifyTelegramRequest } from '../security.mjs';

/**
 * @param {object} options
 * @param {string} options.webhookSecret
 * @param {boolean} options.checkTelegramIp
 * @param {string|null} options.clientIpHeader  заголовок туннеля с реальным IP (или null)
 * @param {(c: import('hono').Context) => string|undefined} options.getPeerIp  IP TCP-соединения
 * @param {{ warn: Function }} options.logger
 */
export function telegramAuth({ webhookSecret, checkTelegramIp, clientIpHeader, getPeerIp, logger }) {
  return createMiddleware(async (c, next) => {
    const result = verifyTelegramRequest(
      {
        secretToken: c.req.header(SECRET_HEADER),
        peerIp: checkTelegramIp ? getPeerIp(c) : undefined,
        forwardedIp: clientIpHeader ? c.req.header(clientIpHeader) : undefined,
      },
      { webhookSecret, checkTelegramIp },
    );

    if (!result.ok) {
      logger.warn(`Отклонён webhook-запрос: ${result.reason}`);
      return c.text('forbidden', result.status);
    }
    await next();
  });
}
