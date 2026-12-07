import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isValidSecret } from '../src/presentation/http/security.mjs';
import { createApp } from '../src/presentation/http/app.mjs';

const silent = { info() {}, warn() {}, error() {} };
const SECRET = 'test_secret_'.padEnd(48, 'x');
const PATH = '/telegram/webhook';

test('isValidSecret', () => {
  assert.ok(isValidSecret('abc', 'abc'));
  assert.ok(!isValidSecret('abd', 'abc'));
  assert.ok(!isValidSecret('abcd', 'abc'));
  assert.ok(!isValidSecret(undefined, 'abc'));
});

/** Приложение Hono целиком, без сети: запросы идут через app.request(). */
function makeApp() {
  const handled = [];
  const app = createApp({
    config: { webhookPath: PATH, webhookSecret: SECRET, maxBodyBytes: 1024 },
    handleUpdate: async (u) => handled.push(u.update_id),
    logger: silent,
  });
  return { app, handled };
}

const post = (app, { secret = SECRET, body = '{"update_id":1}', type = 'application/json' } = {}) =>
  app.request(PATH, {
    method: 'POST',
    headers: {
      'content-type': type,
      ...(secret != null && { 'x-telegram-bot-api-secret-token': secret }),
    },
    body,
  });

test('webhook: принимает корректный запрос Telegram и отбрасывает повтор', async () => {
  const { app, handled } = makeApp();
  const res = await post(app);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.equal((await post(app)).status, 200);
  assert.deepEqual(handled, [1]);
});

test('webhook: без секрета или с чужим секретом — 401', async () => {
  const { app, handled } = makeApp();
  assert.equal((await post(app, { secret: null })).status, 401);
  assert.equal((await post(app, { secret: 'wrong' })).status, 401);
  assert.deepEqual(handled, []);
});

test('webhook: мусор, большое тело, не тот тип/метод/путь', async () => {
  const { app } = makeApp();
  assert.equal((await post(app, { body: 'not json' })).status, 400);
  assert.equal((await post(app, { body: '{"x":1}' })).status, 400);
  assert.equal((await post(app, { type: 'text/plain' })).status, 415);
  assert.equal((await post(app, { body: JSON.stringify({ update_id: 2, pad: 'x'.repeat(2048) }) })).status, 413);
  assert.equal((await app.request(PATH)).status, 405);
  assert.equal((await app.request('/other', { method: 'POST' })).status, 404);
  const health = await app.request('/health');
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { status: 'ok' });
});
