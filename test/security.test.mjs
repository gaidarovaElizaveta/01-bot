import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isTelegramIp, resolveClientIp, safeEqual } from '../src/presentation/http/security.mjs';
import { createApp } from '../src/presentation/http/app.mjs';

const silent = { info() {}, warn() {}, error() {} };
const SECRET = 'test_secret_'.padEnd(48, 'x');
const PATH = '/telegram/webhook';

test('isTelegramIp: только сети Telegram', () => {
  assert.ok(isTelegramIp('149.154.167.220'));
  assert.ok(isTelegramIp('91.108.6.1'));
  assert.ok(isTelegramIp('::ffff:149.154.160.1'));
  assert.ok(!isTelegramIp('149.154.176.1'));
  assert.ok(!isTelegramIp('8.8.8.8'));
  assert.ok(!isTelegramIp('127.0.0.1'));
  assert.ok(!isTelegramIp(undefined));
});

test('safeEqual', () => {
  assert.ok(safeEqual('abc', 'abc'));
  assert.ok(!safeEqual('abc', 'abd'));
  assert.ok(!safeEqual('abc', 'abcd'));
});

test('resolveClientIp: заголовку туннеля верим только с loopback', () => {
  assert.equal(resolveClientIp({ peerIp: '127.0.0.1', forwardedIp: '149.154.167.220' }), '149.154.167.220');
  assert.equal(resolveClientIp({ peerIp: '127.0.0.1', forwardedIp: undefined }), '127.0.0.1');
  assert.equal(resolveClientIp({ peerIp: '10.0.0.5', forwardedIp: '149.154.167.220' }), '10.0.0.5');
});

/** Приложение Hono целиком, без сети: запросы идут через app.request(). */
function makeApp({ clientIpHeader = 'cf-connecting-ip', peerIp = '127.0.0.1' } = {}) {
  const handled = [];
  const app = createApp({
    config: {
      webhookPath: PATH,
      webhookSecret: SECRET,
      checkTelegramIp: Boolean(clientIpHeader),
      clientIpHeader,
      maxBodyBytes: 1024,
    },
    handleUpdate: async (u) => handled.push(u.update_id),
    getPeerIp: () => peerIp,
    logger: silent,
  });
  return { app, handled };
}

const post = (app, { secret = SECRET, ip = '149.154.167.220', body = '{"update_id":1}', type = 'application/json' } = {}) =>
  app.request(PATH, {
    method: 'POST',
    headers: {
      'content-type': type,
      ...(secret != null && { 'x-telegram-bot-api-secret-token': secret }),
      ...(ip && { 'cf-connecting-ip': ip }),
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

test('webhook: верный секрет, но IP не Telegram — 403', async () => {
  const { app } = makeApp();
  assert.equal((await post(app, { ip: '8.8.8.8' })).status, 403);
  assert.equal((await post(app, { ip: null })).status, 403);
});

test('webhook: соединение не с loopback — заголовок туннеля игнорируется', async () => {
  const { app } = makeApp({ peerIp: '10.0.0.5' });
  assert.equal((await post(app)).status, 403);
});

test('webhook: туннель без доверенного IP (localhost.run) — проверка IP выключена, решает секрет', async () => {
  const { app } = makeApp({ clientIpHeader: null });
  assert.equal((await post(app, { ip: '8.8.8.8' })).status, 200);
  assert.equal((await post(app, { secret: 'wrong', ip: '149.154.167.220' })).status, 401);
});

test('webhook: мусор, большое тело, не тот тип/метод/путь', async () => {
  const { app } = makeApp();
  assert.equal((await post(app, { body: 'not json' })).status, 400);
  assert.equal((await post(app, { body: '{"x":1}' })).status, 400);
  assert.equal((await post(app, { type: 'text/plain' })).status, 415);
  assert.equal((await post(app, { body: JSON.stringify({ update_id: 2, pad: 'x'.repeat(2048) }) })).status, 413);
  assert.equal((await app.request(PATH)).status, 405);
  assert.equal((await app.request('/other', { method: 'POST' })).status, 404);
  assert.equal(await (await app.request('/health')).text(), 'ok');
});
