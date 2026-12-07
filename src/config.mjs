/**
 * Конфигурация приложения — только из переменных окружения (process.env).
 *
 * Код не читает файлы с секретами и ничего не генерирует. Откуда взялись переменные,
 * решает запуск: npm-скрипты передают Node флаг --env-file-if-exists=.env,
 * а переменные, уже заданные в окружении (shell, CI, хостинг), важнее значений из .env.
 * Образец со списком переменных — .env.example.
 */
import { registerSecret } from './shared/logger.mjs';

// Telegram разрешает в secret_token только A-Z a-z 0-9 _ - и длину 1..256; берём от 32 символов.
const WEBHOOK_SECRET_FORMAT = /^[A-Za-z0-9_-]{32,256}$/;
const GENERATE_HINT = 'node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'base64url\'))"';

const env = process.env;
const missing = [];

/**
 * Без обязательных настроек приложение не запускается: короткое сообщение без стектрейса
 * и код выхода 1, чтобы запуск (npm, systemd, CI) сразу увидел ошибку.
 */
function failStartup(message) {
  console.error(`✖ Ошибка конфигурации: ${message}`);
  process.exit(1);
}

function secret(name) {
  const value = env[name]?.trim();
  if (!value) missing.push(name);
  return value ?? '';
}

const telegramToken = secret('TELEGRAM_TOKEN');
const weatherApiKey = secret('WEATHER_API_KEY');
/** Общий секрет («печать») между Telegram и нами: Telegram получает его в setWebhook. */
const webhookSecret = secret('WEBHOOK_SECRET');

if (missing.length > 0) {
  failStartup(
    `Не заданы переменные окружения: ${missing.join(', ')}. ` +
      'Скопируйте .env.example в .env и заполните его или задайте их в окружении.',
  );
}
if (!WEBHOOK_SECRET_FORMAT.test(webhookSecret)) {
  failStartup(`WEBHOOK_SECRET: 32–256 символов из A-Z a-z 0-9 _ -. Сгенерировать: ${GENERATE_HINT}`);
}

/**
 * Публичный адрес сервиса (например, https://zero1-bot.onrender.com).
 * Если задан, приложение при старте само регистрирует на нём webhook — туннель не нужен.
 */
const publicUrl = env.PUBLIC_URL?.trim().replace(/\/+$/, '') || null;
if (publicUrl) {
  let parsed = null;
  try {
    parsed = new URL(publicUrl);
  } catch {
    // ниже — понятная ошибка
  }
  if (parsed?.protocol !== 'https:') failStartup(`PUBLIC_URL должен быть https-адресом, получено: ${publicUrl}`);
}

export const config = Object.freeze({
  telegramToken,
  weatherApiKey,
  webhookSecret,

  publicUrl,

  // По умолчанию слушаем только loopback: локально снаружи сервер доступен лишь через туннель.
  // На хостинге (Render) нужно HOST=0.0.0.0, порт хостинг передаёт в PORT.
  host: env.HOST ?? '127.0.0.1',
  port: Number(env.PORT ?? 3000),
  webhookPath: '/telegram/webhook',

  // Адреса внешних API без ключа. Переопределяются для проверки отказов (AC «неверный адрес»).
  jokeApiUrl: env.JOKE_API_URL ?? 'https://v2.jokeapi.dev',
  dogApiUrl: env.DOG_API_URL ?? 'https://dog.ceo/api',

  httpTimeoutMs: 8_000,
  maxBodyBytes: 256 * 1024,
});

registerSecret(config.telegramToken);
registerSecret(config.weatherApiKey);
registerSecret(config.webhookSecret);
