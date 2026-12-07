/**
 * Обёртка для скриптов: клиент Telegram из конфигурации и регистрация webhook.
 * Сам «договор» с Telegram — в src/presentation/telegram/webhookSetup.mjs.
 */
import { config } from '../../src/config.mjs';
import { createTelegramClient } from '../../src/adapters/telegramClient.mjs';
import { registerWebhook as register } from '../../src/presentation/telegram/webhookSetup.mjs';

export const telegram = createTelegramClient({ token: config.telegramToken, timeoutMs: 15_000 });

// Ручная регистрация и туннель сбрасывают накопившиеся обновления: адрес сменился, старые уже не нужны.
export function registerWebhook(publicBaseUrl) {
  return register({
    telegram,
    publicUrl: publicBaseUrl,
    webhookPath: config.webhookPath,
    secret: config.webhookSecret,
    dropPending: true,
  });
}

export async function printWebhookInfo() {
  const info = await telegram.getWebhookInfo();
  console.log(JSON.stringify(info, null, 2));
  return info;
}
