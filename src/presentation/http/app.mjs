/**
 * HTTP-приложение на Hono: один webhook-эндпоинт и /health.
 * Не зависит от рантайма — запускается в index.mjs через @hono/node-server,
 * а в тестах вызывается напрямую через app.request().
 *
 * Цепочка webhook: secret token → JSON → лимит тела → разбор Update → 200 OK → обработка.
 * Секрет проверяется первым: тело чужих запросов даже не читается.
 */
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { secureHeaders } from 'hono/secure-headers';
import { SECRET_HEADER, createUpdateDeduplicator, isValidSecret } from './security.mjs';

export function createApp({ config, handleUpdate, logger }) {
  const dedup = createUpdateDeduplicator();
  const app = new Hono();

  app.use(secureHeaders());
  app.use(async (c, next) => {
    await next();
    c.header('cache-control', 'no-store');
  });

  // Только «сервис запущен»: без секретов и без обращений к внешним сервисам.
  app.get('/health', (c) => c.json({ status: 'ok' }));

  app.post(
    config.webhookPath,
    async (c, next) => {
      if (!isValidSecret(c.req.header(SECRET_HEADER), config.webhookSecret)) {
        logger.warn('Отклонён webhook-запрос: неверный или отсутствующий secret token');
        return c.text('forbidden', 401);
      }
      if (!c.req.header('content-type')?.startsWith('application/json')) {
        return c.text('unsupported media type', 415);
      }
      await next();
    },
    bodyLimit({ maxSize: config.maxBodyBytes, onError: (c) => c.text('payload too large', 413) }),
    async (c) => {
      let update;
      try {
        update = await c.req.json();
      } catch {
        return c.text('bad request', 400);
      }
      if (!Number.isSafeInteger(update?.update_id)) return c.text('bad request', 400);

      // Обрабатываем в фоне: Telegram сразу получает 200 и не шлёт ретраи,
      // пока мы ждём внешние API.
      if (dedup.isDuplicate(update.update_id)) {
        logger.warn(`Повтор update_id=${update.update_id}, пропускаю`);
      } else {
        handleUpdate(update).catch((err) => logger.error(`Ошибка обработки update_id=${update.update_id}:`, err));
      }
      return c.text('ok');
    },
  );
  app.all(config.webhookPath, (c) => c.text('method not allowed', 405));

  app.notFound((c) => c.text('not found', 404));
  app.onError((err, c) => {
    logger.error('Необработанная ошибка HTTP:', err);
    return c.text('internal error', 500);
  });

  return app;
}
