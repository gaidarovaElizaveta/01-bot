/**
 * Старт приложения без обязательных переменных окружения.
 *
 * Каждый случай запускает настоящий процесс `node src/index.mjs` с окружением,
 * собранным в тесте (без .env и без переменных из shell), и проверяет,
 * что процесс сразу падает с понятным сообщением и не начинает слушать порт.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REQUIRED = ['TELEGRAM_TOKEN', 'WEATHER_API_KEY', 'WEBHOOK_SECRET'];

// Фейковые значения в правильном формате: до сети дело не доходит.
const VALID = {
  TELEGRAM_TOKEN: '123456:test-token',
  WEATHER_API_KEY: 'test-weather-key',
  WEBHOOK_SECRET: 'a'.repeat(43),
};

/** Запускает node с аргументами в чистом окружении: только PATH и переданные переменные. */
function run(args, vars) {
  return spawnSync(process.execPath, args, {
    cwd: ROOT,
    env: { PATH: process.env.PATH, PORT: '0', ...vars },
    encoding: 'utf8',
    timeout: 10_000,
  });
}

function assertFailsOnStart(result, pattern) {
  assert.equal(result.status, 1, 'процесс должен завершиться с кодом 1');
  assert.equal(result.signal, null, 'процесс должен упасть сам, а не по таймауту');
  assert.match(result.stderr, pattern);
  assert.match(result.stderr, /^✖ Ошибка конфигурации: /m);
  assert.doesNotMatch(result.stderr, /\n\s+at /, 'без стектрейса');
  assert.doesNotMatch(result.stdout + result.stderr, /Сервер слушает/);
}

test('старт без всех обязательных переменных: падает и перечисляет их', () => {
  const result = run(['src/index.mjs'], {});
  assertFailsOnStart(result, /Не заданы переменные окружения: TELEGRAM_TOKEN, WEATHER_API_KEY, WEBHOOK_SECRET/);
});

for (const name of REQUIRED) {
  test(`старт без ${name}: падает и называет именно её`, () => {
    const vars = { ...VALID };
    delete vars[name];
    const result = run(['src/index.mjs'], vars);
    assertFailsOnStart(result, new RegExp(`Не заданы переменные окружения: ${name}\\.`));
  });

  test(`старт с пустым ${name} (только пробелы): падает`, () => {
    const result = run(['src/index.mjs'], { ...VALID, [name]: '   ' });
    assertFailsOnStart(result, new RegExp(`Не заданы переменные окружения: ${name}\\.`));
  });
}

test('старт с WEBHOOK_SECRET неверного формата: падает', () => {
  for (const bad of ['short', 'a'.repeat(31), `${'a'.repeat(40)}!`, 'a'.repeat(257)]) {
    const result = run(['src/index.mjs'], { ...VALID, WEBHOOK_SECRET: bad });
    assertFailsOnStart(result, /WEBHOOK_SECRET: 32–256 символов/);
  }
});

test('скрипты управления (туннель, webhook) тоже не стартуют без переменных', () => {
  for (const file of ['scripts/tunnel.mjs', 'scripts/webhook.mjs']) {
    assertFailsOnStart(run([file], {}), /Не заданы переменные окружения/);
  }
});

test('со всеми переменными конфигурация загружается, секреты не попадают в вывод', () => {
  const result = run(
    ['--input-type=module', '-e', "const { config } = await import('./src/config.mjs'); console.log(Object.keys(config).length)"],
    VALID,
  );
  assert.equal(result.status, 0, result.stderr);
  for (const value of Object.values(VALID)) assert.ok(!result.stdout.includes(value));
});

test('PUBLIC_URL не https: падает на старте', () => {
  for (const bad of ['http://zero1-bot.onrender.com', 'zero1-bot.onrender.com']) {
    const result = run(['src/index.mjs'], { ...VALID, PUBLIC_URL: bad });
    assertFailsOnStart(result, /PUBLIC_URL должен быть https-адресом/);
  }
});

test('PUBLIC_URL: лишний слеш в конце убирается', () => {
  const result = run(
    ['--input-type=module', '-e', "const { config } = await import('./src/config.mjs'); console.log(config.publicUrl)"],
    { ...VALID, PUBLIC_URL: 'https://zero1-bot.onrender.com/' },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), 'https://zero1-bot.onrender.com');
});
