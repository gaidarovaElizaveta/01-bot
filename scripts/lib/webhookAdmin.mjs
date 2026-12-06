/**
 * Регистрация webhook в Telegram. Здесь заключается «договор»:
 * Telegram получает URL и secret_token, которым будет подписывать каждый запрос.
 */
import { config } from '../../src/config.mjs';
import { createTelegramClient } from '../../src/data/telegramClient.mjs';
import { BOT_COMMANDS } from '../../src/presentation/telegram/commandController.mjs';

export const telegram = createTelegramClient({ token: config.telegramToken, timeoutMs: 15_000 });

export async function registerWebhook(publicBaseUrl) {
  const base = new URL(publicBaseUrl);
  if (base.protocol !== 'https:') throw new Error('Telegram принимает только https-адреса webhook');
  const url = new URL(config.webhookPath, base).toString();

  await telegram.setWebhook({
    url,
    secret_token: config.webhookSecret,
    allowed_updates: ['message'], // получаем только то, что обрабатываем
    max_connections: 10,
    drop_pending_updates: true,
  });
  await telegram.setMyCommands(BOT_COMMANDS);
  return url;
}

export async function printWebhookInfo() {
  const info = await telegram.getWebhookInfo();
  console.log(JSON.stringify(info, null, 2));
  return info;
}
