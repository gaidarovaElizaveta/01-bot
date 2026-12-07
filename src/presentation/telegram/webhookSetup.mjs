/**
 * Регистрация webhook в Telegram — «договор»: Telegram получает URL и secret_token,
 * которым будет подписывать каждый запрос, и меню команд бота.
 * Используется при старте приложения (PUBLIC_URL) и скриптами tunnel / webhook:set.
 */
import { BOT_COMMANDS } from './commandController.mjs';

/**
 * @param {object} p
 * @param {{ setWebhook: Function, setMyCommands: Function }} p.telegram
 * @param {string} p.publicUrl    https://… — публичный адрес сервиса
 * @param {string} p.webhookPath  /telegram/webhook
 * @param {string} p.secret       WEBHOOK_SECRET
 * @param {boolean} [p.dropPending]  сбросить накопившиеся обновления
 * @returns {Promise<string>} полный URL webhook
 */
export async function registerWebhook({ telegram, publicUrl, webhookPath, secret, dropPending = false }) {
  const base = new URL(publicUrl);
  if (base.protocol !== 'https:') throw new Error('Telegram принимает только https-адреса webhook');
  const url = new URL(webhookPath, base).toString();

  await telegram.setWebhook({
    url,
    secret_token: secret,
    allowed_updates: ['message'], // получаем только то, что обрабатываем
    max_connections: 10,
    drop_pending_updates: dropPending,
  });
  await telegram.setMyCommands(BOT_COMMANDS);
  return url;
}
