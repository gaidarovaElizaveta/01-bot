/**
 * Маршрут webhook Telegram — отдельное Hono-приложение, монтируется в app.mjs.
 * Цепочка: telegramAuth → JSON → bodyLimit → разбор Update → 200 OK → обработка.
 * Проверка подлинности стоит первой: тело чужих запросов даже не читается.
 */
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { telegramAuth } from '../middleware/telegramAuth.mjs';
import { createUpdateDeduplicator } from '../security.mjs';

export function createTelegramWebhookRoute({ config, handleUpdate, getPeerIp, logger }) {
  const dedup = createUpdateDeduplicator();
  const route = new Hono();

  route.post(
    '/',
    telegramAuth({ ...config, getPeerIp, logger }),
    async (c, next) => {
      if (!c.req.header('content-type')?.startsWith('application/json')) {
        return c.text('unsupported media type', 415);
      }
      await next();
    },
    bodyLimit({
      maxSize: config.maxBodyBytes,
      onError: (c) => c.text('payload too large', 413),
    }),
    async (c) => {
      let update;
      try {
        update = await c.req.json();
      } catch {
        return c.text('bad request', 400);
      }
      if (!Number.isSafeInteger(update?.update_id)) return c.text('bad request', 400);

      // Обрабатываем в фоне: Telegram получает 200 сразу и не шлёт ретраи,
      // пока мы ждём внешние API.
      if (dedup.isDuplicate(update.update_id)) {
        logger.warn(`Повтор update_id=${update.update_id}, пропускаю`);
      } else {
        handleUpdate(update).catch((err) =>
          logger.error(`Ошибка обработки update_id=${update.update_id}:`, err),
        );
      }
      return c.text('ok');
    },
  );

  route.all('/', (c) => c.text('method not allowed', 405));

  return route;
}
