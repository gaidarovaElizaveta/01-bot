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

/**
 * Туннели и то, можно ли им доверять в вопросе «с какого IP пришёл запрос».
 *  - cloudflare:    Cloudflare сам выставляет CF-Connecting-IP (клиент не может его подделать).
 *  - localhost.run: заголовки клиента проходят как есть, реальный IP не передаётся →
 *                   проверить сеть Telegram невозможно, остаётся только secret token.
 */
export const TUNNELS = {
  cloudflare: { clientIpHeader: 'cf-connecting-ip' },
  'localhost.run': { clientIpHeader: null },
};

const tunnel = process.env.TUNNEL ?? 'localhost.run';
if (!Object.hasOwn(TUNNELS, tunnel)) {
  throw new Error(`TUNNEL: одно из ${Object.keys(TUNNELS).join(', ')}`);
}
const { clientIpHeader } = TUNNELS[tunnel];

export const config = Object.freeze({
  telegramToken: required(TELEGRAM_TOKEN, 'TELEGRAM_TOKEN'),
  weatherApiKey: required(WEATHER_API_KEY, 'WEATHER_API_KEY'),
  webhookSecret,

  // Слушаем только loopback: снаружи сервер доступен исключительно через туннель.
  host: process.env.HOST ?? '127.0.0.1',
  port: Number(process.env.PORT ?? 3000),
  webhookPath: '/telegram/webhook',

  tunnel,
  // Заголовок с реальным IP клиента, которому можно доверять (зависит от туннеля).
  clientIpHeader,
  // Проверка сети Telegram — только если туннель честно сообщает IP клиента.
  checkTelegramIp: Boolean(clientIpHeader) && process.env.TELEGRAM_IP_CHECK !== 'false',

  httpTimeoutMs: 8_000,
  maxBodyBytes: 256 * 1024,
});

registerSecret(config.telegramToken);
registerSecret(config.weatherApiKey);
registerSecret(config.webhookSecret);
