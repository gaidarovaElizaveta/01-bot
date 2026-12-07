import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerWebhook } from '../src/presentation/telegram/webhookSetup.mjs';
import { BOT_COMMANDS } from '../src/presentation/telegram/commandController.mjs';

test('registerWebhook: URL, secret_token, без сброса обновлений по умолчанию, меню команд', async () => {
  const calls = [];
  const telegram = {
    setWebhook: async (p) => calls.push(['setWebhook', p]),
    setMyCommands: async (c) => calls.push(['setMyCommands', c]),
  };
  const url = await registerWebhook({
    telegram,
    publicUrl: 'https://zero1-bot.onrender.com',
    webhookPath: '/telegram/webhook',
    secret: 's'.repeat(43),
  });
  assert.equal(url, 'https://zero1-bot.onrender.com/telegram/webhook');
  assert.deepEqual(calls[0], ['setWebhook', {
    url,
    secret_token: 's'.repeat(43),
    allowed_updates: ['message'],
    max_connections: 10,
    drop_pending_updates: false,
  }]);
  assert.deepEqual(calls[1], ['setMyCommands', BOT_COMMANDS]);

  await assert.rejects(
    registerWebhook({ telegram, publicUrl: 'http://x.test', webhookPath: '/w', secret: 'x' }),
    /только https/,
  );
});
