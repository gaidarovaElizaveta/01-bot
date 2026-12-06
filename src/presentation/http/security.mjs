/**
 * Проверки подлинности входящих webhook-запросов.
 *
 * Уровни защиты (все должны пройти):
 *  1. Общий секрет. При setWebhook мы передаём Telegram `secret_token`; Telegram
 *     присылает его в заголовке X-Telegram-Bot-Api-Secret-Token в каждом запросе.
 *     Секрет знают только Telegram и наш сервер — это и есть «печать» договора.
 *     Сравнение — за постоянное время (timingSafeEqual), чтобы не было утечки по таймингу.
 *  2. Сеть отправителя. Telegram шлёт webhooks из 149.154.160.0/20 и 91.108.4.0/22
 *     (https://core.telegram.org/bots/webhooks). Реальный IP берём из заголовка,
 *     который выставляет сам туннель (Cloudflare: CF-Connecting-IP), и только если
 *     соединение пришло с loopback, т.е. от локального агента туннеля.
 *     Если туннель такого заголовка не даёт (localhost.run), проверка выключается
 *     в config — заголовок от клиента подделывается тривиально.
 */
import { createHash, timingSafeEqual } from 'node:crypto';
import { BlockList, isIP } from 'node:net';

export const SECRET_HEADER = 'x-telegram-bot-api-secret-token';

const telegramNetworks = new BlockList();
telegramNetworks.addSubnet('149.154.160.0', 20, 'ipv4');
telegramNetworks.addSubnet('91.108.4.0', 22, 'ipv4');

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

/** Сравнение строк за постоянное время, независимо от длины. */
export function safeEqual(a, b) {
  const digest = (s) => createHash('sha256').update(String(s)).digest();
  return timingSafeEqual(digest(a), digest(b));
}

export function isTelegramIp(ip) {
  if (!ip) return false;
  const normalized = ip.startsWith('::ffff:') ? ip.slice(7) : ip;
  return isIP(normalized) === 4 && telegramNetworks.check(normalized, 'ipv4');
}

/**
 * IP исходного клиента. Заголовку туннеля (forwardedIp) доверяем, только если
 * TCP-соединение пришло с loopback, т.е. от локального агента туннеля.
 */
export function resolveClientIp({ peerIp, forwardedIp }) {
  if (LOOPBACK.has(peerIp) && typeof forwardedIp === 'string' && forwardedIp) return forwardedIp.trim();
  return peerIp;
}

/**
 * Чистая функция, не зависит от HTTP-фреймворка.
 * @param {{ secretToken?: string, peerIp?: string, forwardedIp?: string }} request
 * @param {{ webhookSecret: string, checkTelegramIp: boolean }} policy
 * @returns {{ ok: true } | { ok: false, status: 401 | 403, reason: string }}
 */
export function verifyTelegramRequest({ secretToken, peerIp, forwardedIp }, { webhookSecret, checkTelegramIp }) {
  if (typeof secretToken !== 'string' || !safeEqual(secretToken, webhookSecret)) {
    return { ok: false, status: 401, reason: 'неверный или отсутствующий secret token' };
  }

  if (checkTelegramIp) {
    const ip = resolveClientIp({ peerIp, forwardedIp });
    if (!isTelegramIp(ip)) {
      return { ok: false, status: 403, reason: `IP ${ip} не из сетей Telegram` };
    }
  }

  return { ok: true };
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
