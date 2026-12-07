/**
 * Composition root: собирает три слоя и запускает HTTP-сервер.
 *
 *   presentation (Hono http, telegram)  →  business (use cases)  →  data (API clients)
 */
import { serve } from '@hono/node-server';
import { config } from './config.mjs';
import { logger } from './shared/logger.mjs';

import { createTelegramClient } from './data/telegramClient.mjs';
import { createWeatherApiClient } from './data/weatherApiClient.mjs';
import { createFrankfurterClient } from './data/frankfurterClient.mjs';
import { createJokeApiClient } from './data/jokeApiClient.mjs';
import { createDogCeoClient } from './data/dogCeoClient.mjs';

import { createWeatherUseCases } from './business/weather.mjs';
import { createCurrencyUseCases } from './business/currency.mjs';
import { createJokeUseCases } from './business/joke.mjs';
import { createDogUseCases } from './business/dog.mjs';

import { createCommandController } from './presentation/telegram/commandController.mjs';
import { createApp } from './presentation/http/app.mjs';
import { registerWebhook } from './presentation/telegram/webhookSetup.mjs';

const { httpTimeoutMs: timeoutMs } = config;

// Data
const telegram = createTelegramClient({ token: config.telegramToken, timeoutMs });
const weatherClient = createWeatherApiClient({ apiKey: config.weatherApiKey, timeoutMs });
const ratesClient = createFrankfurterClient({ timeoutMs });
const jokeClient = createJokeApiClient({ baseUrl: config.jokeApiUrl, timeoutMs });
const dogClient = createDogCeoClient({ baseUrl: config.dogApiUrl, timeoutMs });

// Business: юзкейсы getCurrentWeather (UC-2), convertCurrency (UC-3), listCurrencies (UC-4),
// getJoke (UC-5), getRandomDogPhoto (UC-6)
const useCases = {
  ...createWeatherUseCases({ weatherClient }),
  ...createCurrencyUseCases({ ratesClient }),
  ...createJokeUseCases({ jokeClient }),
  ...createDogUseCases({ dogClient }),
};

// Presentation
let botUsername = null;
try {
  botUsername = (await telegram.getMe()).username;
  logger.info(`Бот: @${botUsername}`);
} catch (err) {
  logger.warn('Не удалось получить getMe (проверьте TELEGRAM_TOKEN):', err);
}

const handleUpdate = createCommandController({ telegram, useCases, logger, botUsername });
const app = createApp({ config, handleUpdate, logger });

const server = serve({ fetch: app.fetch, hostname: config.host, port: config.port }, () => {
  logger.info(`Сервер слушает http://${config.host}:${config.port}${config.webhookPath}`);
  if (config.publicUrl) void setupWebhook();
});

// На хостинге с постоянным адресом (PUBLIC_URL) webhook регистрируем сами при каждом старте.
// Накопившиеся обновления не сбрасываем: после «сна» бесплатного инстанса Render
// именно запрос Telegram его и будит, и это сообщение не должно потеряться.
async function setupWebhook() {
  try {
    const url = await registerWebhook({
      telegram,
      publicUrl: config.publicUrl,
      webhookPath: config.webhookPath,
      secret: config.webhookSecret,
    });
    logger.info(`Webhook зарегистрирован: ${url}`);
  } catch (err) {
    logger.error('Не удалось зарегистрировать webhook (PUBLIC_URL):', err);
  }
}
// Защита от «медленных» клиентов.
server.headersTimeout = 5_000;
server.requestTimeout = 10_000;
server.keepAliveTimeout = 5_000;

function shutdown(signal) {
  logger.info(`${signal}: останавливаюсь…`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3_000).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
