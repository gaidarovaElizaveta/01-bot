#!/usr/bin/env node
/**
 * Поднимает туннель к локальному серверу и регистрирует webhook в Telegram
 * с secret_token. При смене публичного адреса перерегистрирует webhook,
 * при обрыве — переподключается. Ctrl+C снимает webhook.
 *
 * Провайдер выбирается переменной TUNNEL (та же, что читает сервер):
 *   localhost.run (по умолчанию) — SSH-туннель, ничего ставить не нужно.
 *                   Домен *.lhr.life периодически меняется.
 *   cloudflare    — Cloudflare Quick Tunnel, нужен cloudflared (brew install cloudflared).
 *                   Даёт доверенный CF-Connecting-IP → работает проверка IP Telegram.
 */
import { spawn } from 'node:child_process';
import { config } from '../src/config.mjs';
import { registerWebhook, telegram } from './lib/webhookAdmin.mjs';

const target = `${config.host}:${config.port}`;

const PROVIDERS = {
  'localhost.run': {
    command: 'ssh',
    args: [
      '-o', 'StrictHostKeyChecking=accept-new',
      '-o', 'ServerAliveInterval=30',
      '-o', 'ServerAliveCountMax=3',
      '-o', 'ExitOnForwardFailure=yes',
      '-T', '-R', `80:${target}`,
      'nokey@localhost.run',
    ],
    urlRe: /https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.lhr\.life/g,
    isReady: () => true, // адрес печатается уже после установки туннеля
    notFound: 'ssh не найден',
  },
  cloudflare: {
    command: 'cloudflared',
    // http2 (TCP) вместо QUIC (UDP): QUIC часто режут сети. Вернуть: TUNNEL_PROTOCOL=quic
    args: ['tunnel', '--no-autoupdate', '--protocol', process.env.TUNNEL_PROTOCOL ?? 'http2', '--url', `http://${target}`],
    urlRe: /https:\/\/[a-z0-9-]+\.trycloudflare\.com/g,
    isReady: (text) => /Registered tunnel connection/.test(text),
    notFound: 'cloudflared не найден. Установите: brew install cloudflared',
  },
};

const provider = PROVIDERS[config.tunnel];
let child = null;
let stopping = false;
let currentUrl = null; // адрес, на который зарегистрирован webhook
let pendingUrl = null; // последний увиденный адрес, ждёт готовности туннеля

function start() {
  console.log(`Запускаю туннель ${config.tunnel} → http://${target}`);
  pendingUrl = null;
  child = spawn(provider.command, provider.args, { stdio: ['ignore', 'pipe', 'pipe'] });

  child.on('error', (err) => {
    console.error(err.code === 'ENOENT' ? provider.notFound : `Не удалось запустить туннель: ${err.message}`);
    process.exit(1);
  });

  const onOutput = (chunk) => {
    const text = chunk.toString();
    if (process.env.TUNNEL_VERBOSE) process.stderr.write(text);

    const urls = text.match(provider.urlRe);
    if (urls) pendingUrl = urls.at(-1);
    if (pendingUrl && pendingUrl !== currentUrl && provider.isReady(text)) {
      currentUrl = pendingUrl;
      registerWithRetry(currentUrl);
    }
  };
  child.stdout.on('data', onOutput);
  child.stderr.on('data', onOutput);

  child.on('exit', (code) => {
    if (stopping) return process.exit(0);
    console.warn(`Туннель оборвался (код ${code}), переподключаюсь через 3 с…`);
    setTimeout(start, 3_000);
  });
}

async function registerWithRetry(baseUrl) {
  console.log(`Публичный адрес: ${baseUrl}`);
  // DNS нового поддомена расходится не мгновенно — Telegram может не резолвить его сразу.
  for (let attempt = 1; attempt <= 8; attempt++) {
    if (baseUrl !== currentUrl) return; // адрес уже сменился
    try {
      const url = await registerWebhook(baseUrl);
      console.log(`Webhook зарегистрирован: ${url}`);
      console.log('Готово. Пишите боту в Telegram. Ctrl+C — остановить туннель и снять webhook.');
      return;
    } catch (err) {
      console.warn(`Попытка ${attempt}: ${err.message}`);
      await new Promise((r) => setTimeout(r, attempt * 2_000));
    }
  }
  console.error('Не удалось зарегистрировать webhook. Проверьте: npm run webhook:info');
}

async function shutdown() {
  if (stopping) return;
  stopping = true;
  try {
    await telegram.deleteWebhook({ drop_pending_updates: false });
    console.log('\nWebhook снят');
  } catch (err) {
    console.warn(`Не удалось снять webhook: ${err.message}`);
  }
  if (child && child.exitCode === null) child.kill('SIGTERM');
  else process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

start();
