/**
 * Конфигурация приложения. Секреты берутся из token.mjs (в .gitignore),
 * остальное — из переменных окружения с безопасными значениями по умолчанию.
 */
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TELEGRAM_TOKEN, WEATHER_API_KEY } from '../token.mjs';
import { registerSecret } from './shared/logger.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SECRET_FILE = path.join(ROOT, '.webhook-secret');

// Telegram разрешает в secret_token только A-Z a-z 0-9 _ - и длину 1..256.
const SECRET_FORMAT = /^[A-Za-z0-9_-]{32,256}$/;

/**
 * Общий секрет («печать») между Telegram и нашим сервером.
 * Генерируется один раз (256 бит энтропии), хранится в .webhook-secret с правами 600.
 * Его знают только Telegram (получает в setWebhook) и мы.
 */
function loadWebhookSecret() {
  const fromEnv = process.env.WEBHOOK_SECRET?.trim();
  if (fromEnv) return fromEnv;
  if (existsSync(SECRET_FILE)) return readFileSync(SECRET_FILE, 'utf8').trim();

  const secret = randomBytes(32).toString('base64url');
  writeFileSync(SECRET_FILE, `${secret}\n`, { mode: 0o600 });
  return secret;
}

function required(value, name) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`${name} не задан в token.mjs`);
  }
  return value.trim();
}

const webhookSecret = loadWebhookSecret();
if (!SECRET_FORMAT.test(webhookSecret)) {
  throw new Error('WEBHOOK_SECRET: 32–256 символов из A-Z a-z 0-9 _ -');
}

export const config = Object.freeze({
  telegramToken: required(TELEGRAM_TOKEN, 'TELEGRAM_TOKEN'),
  weatherApiKey: required(WEATHER_API_KEY, 'WEATHER_API_KEY'),
  webhookSecret,

  // Слушаем только loopback: снаружи сервер доступен исключительно через туннель.
  host: process.env.HOST ?? '127.0.0.1',
  port: Number(process.env.PORT ?? 3000),
  webhookPath: '/telegram/webhook',

  // Адреса внешних API без ключа. Переопределяются для проверки отказов (AC «неверный адрес»).
  jokeApiUrl: process.env.JOKE_API_URL ?? 'https://v2.jokeapi.dev',
  dogApiUrl: process.env.DOG_API_URL ?? 'https://dog.ceo/api',

  httpTimeoutMs: 8_000,
  maxBodyBytes: 256 * 1024,
});

registerSecret(config.telegramToken);
registerSecret(config.weatherApiKey);
registerSecret(config.webhookSecret);
