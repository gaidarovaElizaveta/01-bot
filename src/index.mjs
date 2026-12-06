/**
 * Composition root: собирает три слоя и запускает HTTP-сервер.
 *
 *   presentation (Hono http, telegram)  →  business (services)  →  data (API clients)
 */
import { config } from './config.mjs';
import { logger } from './shared/logger.mjs';

import { createTelegramClient } from './data/telegramClient.mjs';
import { createWeatherApiClient } from './data/weatherApiClient.mjs';
import { createFrankfurterClient } from './data/frankfurterClient.mjs';

import { createWeatherService } from './business/weatherService.mjs';
import { createCurrencyService } from './business/currencyService.mjs';

import { createUpdateHandler } from './presentation/telegram/updateHandler.mjs';
import { createApp } from './presentation/http/app.mjs';
import { getNodePeerIp, startServer } from './presentation/http/server.mjs';

const { httpTimeoutMs: timeoutMs } = config;

// Data
const telegram = createTelegramClient({ token: config.telegramToken, timeoutMs });
const weatherClient = createWeatherApiClient({ apiKey: config.weatherApiKey, timeoutMs });
const ratesClient = createFrankfurterClient({ timeoutMs });

// Business
const weatherService = createWeatherService({ weatherClient });
const currencyService = createCurrencyService({ ratesClient });

// Presentation
let botUsername = null;
try {
  botUsername = (await telegram.getMe()).username;
  logger.info(`Бот: @${botUsername}`);
} catch (err) {
  logger.warn('Не удалось получить getMe (проверьте TELEGRAM_TOKEN):', err);
}

const handleUpdate = createUpdateHandler({ telegram, weatherService, currencyService, logger, botUsername });
const app = createApp({ config, handleUpdate, getPeerIp: getNodePeerIp, logger });

function logStartup() {
  logger.info(`Сервер слушает http://${config.host}:${config.port}${config.webhookPath}`);
  logger.info(`Туннель: ${config.tunnel}`);
  if (config.checkTelegramIp) {
    logger.info(`Проверка IP Telegram: включена (заголовок ${config.clientIpHeader})`);
  } else {
    logger.warn('Проверка IP Telegram выключена: туннель не передаёт доверенный IP клиента. Защита — secret token.');
  }
}

const server = startServer({ app, host: config.host, port: config.port, onListening: logStartup });

function shutdown(signal) {
  logger.info(`${signal}: останавливаюсь…`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3_000).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
