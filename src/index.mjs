/**
 * Composition root: собирает три слоя и запускает HTTP-сервер.
 *
 *   presentation (Hono http, telegram, presenters)  →  application (use cases)  →  adapters (API clients)
 *   + временное исключение: application → presentation/telegram/presenters
 */
import { serve } from '@hono/node-server';
import { config } from './config.mjs';
import { logger } from './shared/logger.mjs';

import { createTelegramClient } from './adapters/telegramClient.mjs';
import { createWeatherApiClient } from './adapters/weatherApiClient.mjs';
import { createFrankfurterClient } from './adapters/frankfurterClient.mjs';
import { createJokeApiClient } from './adapters/jokeApiClient.mjs';
import { createDogCeoClient } from './adapters/dogCeoClient.mjs';

import { createShowHelp } from './application/showHelp.mjs';
import { createGetCurrentWeather } from './application/getCurrentWeather.mjs';
import { createCurrencyCatalog } from './application/currencyCatalog.mjs';
import { createConvertCurrency } from './application/convertCurrency.mjs';
import { createListCurrencies } from './application/listCurrencies.mjs';
import { createGetJoke } from './application/getJoke.mjs';
import { createGetRandomDogPhoto } from './application/getRandomDogPhoto.mjs';

import { createCommandController } from './presentation/telegram/commandController.mjs';
import { createApp } from './presentation/http/app.mjs';
import { registerWebhook } from './presentation/telegram/webhookSetup.mjs';

const { httpTimeoutMs: timeoutMs } = config;

// Adapters
const telegram = createTelegramClient({ token: config.telegramToken, timeoutMs });
const weatherClient = createWeatherApiClient({ apiKey: config.weatherApiKey, timeoutMs });
const ratesClient = createFrankfurterClient({ timeoutMs });
const jokeClient = createJokeApiClient({ baseUrl: config.jokeApiUrl, timeoutMs });
const dogClient = createDogCeoClient({ baseUrl: config.dogApiUrl, timeoutMs });

// Application: по юзкейсу на команду
const catalog = createCurrencyCatalog({ ratesClient });
const useCases = {
  showHelp: createShowHelp(),                                              // UC-1
  getCurrentWeather: createGetCurrentWeather({ weatherClient, logger }),    // UC-2
  convertCurrency: createConvertCurrency({ ratesClient, catalog, logger }), // UC-3
  listCurrencies: createListCurrencies({ catalog, logger }),               // UC-4
  getJoke: createGetJoke({ jokeClient, logger }),                          // UC-5
  getRandomDogPhoto: createGetRandomDogPhoto({ dogClient, logger }),       // UC-6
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
