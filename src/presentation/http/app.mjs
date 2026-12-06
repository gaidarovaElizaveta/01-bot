/**
 * HTTP-приложение на Hono. Не зависит от рантайма: IP TCP-соединения
 * передаётся снаружи (getPeerIp), поэтому приложение тестируется через
 * app.request() без запуска сервера, а адаптер Node живёт в server.mjs.
 */
import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import { createTelegramWebhookRoute } from './routes/telegramWebhook.mjs';

/**
 * @param {object} deps
 * @param {object} deps.config
 * @param {(update: object) => Promise<void>} deps.handleUpdate
 * @param {(c: import('hono').Context) => string|undefined} deps.getPeerIp
 * @param {{ info: Function, warn: Function, error: Function }} deps.logger
 */
export function createApp({ config, handleUpdate, getPeerIp, logger }) {
  const app = new Hono();

  app.use(secureHeaders());
  app.use(async (c, next) => {
    await next();
    c.header('cache-control', 'no-store');
  });

  app.get('/health', (c) => c.text('ok'));
  app.route(config.webhookPath, createTelegramWebhookRoute({ config, handleUpdate, getPeerIp, logger }));

  app.notFound((c) => c.text('not found', 404));
  app.onError((err, c) => {
    logger.error('Необработанная ошибка HTTP:', err);
    return c.text('internal error', 500);
  });

  return app;
}
