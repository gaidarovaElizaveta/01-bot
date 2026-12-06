#!/usr/bin/env node
/**
 * Поднимает SSH-туннель localhost.run к локальному серверу и регистрирует
 * webhook в Telegram с secret_token. Ничего ставить не нужно — только ssh.
 *
 * localhost.run периодически меняет домен *.lhr.life — скрипт замечает новый
 * адрес и перерегистрирует webhook; при обрыве переподключается.
 * Ctrl+C — остановить туннель и снять webhook.
 */
import { spawn } from 'node:child_process';
import { config } from '../src/config.mjs';
import { registerWebhook, telegram } from './lib/webhookAdmin.mjs';

const target = `${config.host}:${config.port}`;
const URL_RE = /https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.lhr\.life/g;
const SSH_ARGS = [
  '-o', 'StrictHostKeyChecking=accept-new',
  '-o', 'ServerAliveInterval=30',
  '-o', 'ServerAliveCountMax=3',
  '-o', 'ExitOnForwardFailure=yes',
  '-T', '-R', `80:${target}`,
  'nokey@localhost.run',
];

let child = null;
let stopping = false;
let currentUrl = null; // адрес, на который зарегистрирован webhook

function start() {
  console.log(`Запускаю туннель localhost.run → http://${target}`);
  child = spawn('ssh', SSH_ARGS, { stdio: ['ignore', 'pipe', 'pipe'] });

  child.on('error', (err) => {
    console.error(`Не удалось запустить ssh: ${err.message}`);
    process.exit(1);
  });

  const onOutput = (chunk) => {
    const text = chunk.toString();
    if (process.env.TUNNEL_VERBOSE) process.stderr.write(text);
    const url = text.match(URL_RE)?.at(-1);
    if (url && url !== currentUrl) {
      currentUrl = url;
      registerWithRetry(url);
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
      console.log(`Webhook зарегистрирован: ${await registerWebhook(baseUrl)}`);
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
