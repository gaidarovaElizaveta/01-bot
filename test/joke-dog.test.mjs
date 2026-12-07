/**
 * /joke (UC-5) и /dog (UC-6): критерии приёмки из docs/specs/03-joke.md и 04-dog.md.
 * Внешние API подменяются: клиенты — через подмену fetch, юзкейсы — фейковыми клиентами.
 */
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createJokeApiClient } from '../src/data/jokeApiClient.mjs';
import { createDogCeoClient } from '../src/data/dogCeoClient.mjs';
import { createJokeUseCases } from '../src/business/joke.mjs';
import { createDogUseCases } from '../src/business/dog.mjs';
import { createCommandController } from '../src/presentation/telegram/commandController.mjs';
import { ExternalServiceError, NotFoundError, ValidationError } from '../src/shared/errors.mjs';

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

/** Подменяет fetch: запоминает URL и отвечает заданным статусом и телом. */
function stubFetch(status, body) {
  const urls = [];
  globalThis.fetch = async (url) => {
    urls.push(String(url));
    if (status === 'network') throw new TypeError('fetch failed');
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
  };
  return urls;
}

const silentLogger = { info() {}, warn() {}, error() {} };
const JOKE_URL = 'https://jokes.test';
const DOG_URL = 'https://dogs.test/api';

// ── Data: jokeApiClient ──────────────────────────────────────────────

test('jokeApiClient: safe-mode, single и twopart → Joke', async () => {
  const client = createJokeApiClient({ baseUrl: JOKE_URL, timeoutMs: 1000 });

  const urls = stubFetch(200, { error: false, category: 'Programming', type: 'twopart', setup: 'Q?', delivery: 'A.' });
  assert.deepEqual(await client.getRandom('programming'), { category: 'Programming', parts: ['Q?', 'A.'] });
  assert.equal(urls[0], 'https://jokes.test/joke/programming?safe-mode');

  stubFetch(200, { error: false, category: 'Pun', type: 'single', joke: 'Ha.' });
  assert.deepEqual(await client.getRandom('Any'), { category: 'Pun', parts: ['Ha.'] });
});

test('jokeApiClient: 400 + code 106 → NotFoundError, остальное → ExternalServiceError', async () => {
  const client = createJokeApiClient({ baseUrl: JOKE_URL, timeoutMs: 1000 });

  stubFetch(400, { error: true, code: 106, message: 'No matching joke found' });
  await assert.rejects(client.getRandom('foo'), (err) => err instanceof NotFoundError && /«foo»/.test(err.userMessage));

  for (const [status, body] of [[500, { error: true, internalError: true }], [200, 'not json'], [200, { type: 'single' }], ['network']]) {
    stubFetch(status, body);
    await assert.rejects(client.getRandom('Any'), ExternalServiceError, `status ${status}`);
  }
});

// ── Data: dogCeoClient ───────────────────────────────────────────────

test('dogCeoClient: ссылка при success, иначе ExternalServiceError', async () => {
  const client = createDogCeoClient({ baseUrl: DOG_URL, timeoutMs: 1000 });

  const urls = stubFetch(200, { status: 'success', message: 'https://images.dog.ceo/breeds/pug/1.jpg' });
  assert.equal(await client.getRandomImage(), 'https://images.dog.ceo/breeds/pug/1.jpg');
  assert.equal(urls[0], 'https://dogs.test/api/breeds/image/random');

  for (const [status, body] of [[200, { status: 'error', message: 'x' }], [503, {}], ['network']]) {
    stubFetch(status, body);
    await assert.rejects(client.getRandomImage(), ExternalServiceError);
  }
});

// ── Business ─────────────────────────────────────────────────────────

test('UC-5 getJoke: Any по умолчанию, одно слово, только латиница', async () => {
  const asked = [];
  const { getJoke } = createJokeUseCases({
    jokeClient: { getRandom: async (c) => (asked.push(c), { category: c, parts: ['x'] }) },
  });

  await getJoke({ category: '' });
  await getJoke({ category: '  PROGRAMMING ' });
  assert.deepEqual(asked, ['Any', 'PROGRAMMING']);

  await assert.rejects(getJoke({ category: 'programming please' }), ValidationError); // AC-7
  for (const bad of ['../x', 'a?b', 'шутка', 'x'.repeat(21)]) {
    await assert.rejects(getJoke({ category: bad }), NotFoundError, bad);
  }
  assert.equal(asked.length, 2, 'недопустимая категория не доходит до JokeAPI');
});

test('UC-6 getRandomDogPhoto: только https://images.dog.ceo', async () => {
  const make = (url) => createDogUseCases({ dogClient: { getRandomImage: async () => url } }).getRandomDogPhoto();

  assert.deepEqual(await make('https://images.dog.ceo/breeds/pug/1.jpg'), { url: 'https://images.dog.ceo/breeds/pug/1.jpg' });
  for (const bad of ['http://images.dog.ceo/a.jpg', 'https://evil.test/a.jpg', 'https://images.dog.ceo.evil.test/a.jpg', 'не ссылка']) {
    await assert.rejects(make(bad), ExternalServiceError, bad);
  }
});

// ── Presentation: commandController ──────────────────────────────────

function setup({ getJoke, getRandomDogPhoto, sendPhoto } = {}) {
  const sent = [];
  const handle = createCommandController({
    telegram: {
      sendMessage: async (chatId, text) => sent.push({ chatId, text }),
      sendPhoto: sendPhoto ?? (async (chatId, photo) => sent.push({ chatId, photo })),
    },
    useCases: {
      getJoke: getJoke ?? (async () => ({ category: 'Programming', parts: ['What do you call a pile of kittens?', 'A meowntain.'] })),
      getRandomDogPhoto: getRandomDogPhoto ?? (async () => ({ url: 'https://images.dog.ceo/breeds/pug/1.jpg' })),
    },
    logger: silentLogger,
    botUsername: 'my_bot',
  });
  const send = (text, type = 'private') =>
    handle({ update_id: 1, message: { message_id: 1, text, chat: { id: 42, type }, from: { first_name: 'Аня' } } });
  return { sent, send };
}

test('/joke: шутка из двух частей, из одной, в группе с упоминанием', async () => {
  const { sent, send } = setup();
  await send('/joke');
  assert.equal(sent.at(-1).text, '😄 What do you call a pile of kittens?\n\nA meowntain.'); // AC-1, AC-4

  await send('/Joke@my_bot PROGRAMMING', 'group'); // AC-3
  assert.match(sent.at(-1).text, /^😄 /);

  const single = setup({ getJoke: async () => ({ category: 'Pun', parts: ['<b>Ha</b> & co'] }) });
  await single.send('/joke pun');
  assert.equal(single.sent.at(-1).text, '😄 &lt;b&gt;Ha&lt;/b&gt; &amp; co'); // AC-5 + экранирование
});

test('/joke: ошибки с подсказкой формата', async () => {
  const hint = 'Формат: /joke или /joke &lt;категория&gt;\nНапример: /joke programming';
  const { getJoke } = createJokeUseCases({
    jokeClient: { getRandom: async (c) => { throw new NotFoundError(`Не нашёл шуток в категории «${c}».`, { icon: '❌' }); } },
  });
  const { sent, send } = setup({ getJoke });

  await send('/joke foo'); // AC-6
  assert.equal(sent.at(-1).text, `❌ Не нашёл шуток в категории «foo».\n${hint}`);

  await send('/joke programming please'); // AC-7
  assert.equal(sent.at(-1).text, `🤔 Не понял запрос.\n${hint}`);

  const down = setup({
    getJoke: async () => { throw new ExternalServiceError('Сервис шуток сейчас недоступен, попробуй позже.'); },
  });
  await down.send('/joke'); // AC-8
  assert.equal(down.sent.at(-1).text, '⚠️ Сервис шуток сейчас недоступен, попробуй позже.');
});

test('/dog: фото картинкой, слова игнорируются, отказы', async () => {
  const { sent, send } = setup();
  await send('/dog пожалуйста'); // AC-1, AC-4
  assert.deepEqual(sent.at(-1), { chatId: 42, photo: 'https://images.dog.ceo/breeds/pug/1.jpg' });

  const dogDown = setup({
    getRandomDogPhoto: async () => { throw new ExternalServiceError('Сервис с фото собак сейчас недоступен, попробуй позже.'); },
  });
  await dogDown.send('/dog'); // AC-5
  assert.equal(dogDown.sent.at(-1).text, '⚠️ Сервис с фото собак сейчас недоступен, попробуй позже.');

  const tgFails = setup({ sendPhoto: async () => { throw new Error('Telegram sendPhoto: failed to get HTTP URL content'); } });
  await tgFails.send('/dog'); // AC-6
  assert.equal(tgFails.sent.at(-1).text, '⚠️ Не получилось отправить фото, попробуй ещё раз.');
});

test('/start и ответ по умолчанию: все пять команд; в группе бот молчит', async () => {
  const { sent, send } = setup();

  await send('/start'); // AC-9 (joke), AC-7 (dog)
  assert.equal(
    sent.at(-1).text,
    '👋 Привет, Аня! Я умею конвертировать валюты, показывать погоду, шутить и присылать фото собак.\n'
      + 'Попробуй, например:\n/convert 100 USD EUR\n/weather Минск\n/joke programming\n/dog',
  );

  await send('привет'); // AC-10 (joke), AC-8 (dog)
  assert.match(sent.at(-1).text, /^Рад буду помочь, выбери команду:\n/);
  for (const c of ['/start', '/convert', '/weather', '/joke', '/dog']) assert.ok(sent.at(-1).text.includes(c), c);

  const before = sent.length;
  await send('/stats', 'group'); // В-1: чужая команда в группе
  await send('привет', 'supergroup');
  assert.equal(sent.length, before);
});
