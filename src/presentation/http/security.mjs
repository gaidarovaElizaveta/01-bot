/**
 * Подлинность webhook-запросов.
 *
 * При setWebhook мы передаём Telegram `secret_token`, и Telegram присылает его
 * в заголовке X-Telegram-Bot-Api-Secret-Token в каждом запросе. Секрет (256 бит)
 * знают только Telegram и наш сервер — это и есть «печать» договора.
 * Перерегистрировать webhook с другим секретом может только владелец bot token.
 */
import { createHash, timingSafeEqual } from 'node:crypto';

export const SECRET_HEADER = 'x-telegram-bot-api-secret-token';

/** Сравнение за постоянное время, независимо от длины — без утечки по таймингу. */
export function isValidSecret(received, expected) {
  if (typeof received !== 'string') return false;
  const digest = (s) => createHash('sha256').update(s).digest();
  return timingSafeEqual(digest(received), digest(expected));
}

/**
 * Защита от повторной обработки: Telegram может прислать тот же update_id
 * повторно (ретрай), а злоумышленник — переиграть перехваченный запрос.
 */
export function createUpdateDeduplicator(capacity = 1_000) {
  const seen = new Set();
  return {
    /** true, если update_id уже обрабатывался. */
    isDuplicate(updateId) {
      if (seen.has(updateId)) return true;
      seen.add(updateId);
      if (seen.size > capacity) seen.delete(seen.values().next().value);
      return false;
    },
  };
}
