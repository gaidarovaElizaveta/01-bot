import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCommand } from '../src/presentation/telegram/parseCommand.mjs';
import { createCommandController } from '../src/presentation/telegram/commandController.mjs';
import { createWeatherUseCases } from '../src/business/weather.mjs';
import { createCurrencyUseCases } from '../src/business/currency.mjs';
import { NotFoundError, ValidationError } from '../src/shared/errors.mjs';

test('parseCommand', () => {
  assert.deepEqual(parseCommand('/weather  Нижний Новгород '), {
    command: 'weather', mention: null, argsText: 'Нижний Новгород', args: ['Нижний', 'Новгород'],
  });
  assert.equal(parseCommand('/Convert@my_bot 100 usd').mention, 'my_bot');
  assert.equal(parseCommand('/convert@my_bot 100 usd').command, 'convert');
  assert.equal(parseCommand('привет'), null);
});

function fakeRatesClient() {
  const calls = { currencies: 0 };
  return {
    calls,
    getCurrencies: async () => {
      calls.currencies++;
      return { USD: 'Dollar', EUR: 'Euro', GBP: 'Pound', JPY: 'Yen' };
    },
    getLatestRates: async (base, symbols) => ({
      base, date: '2026-12-03', rates: Object.fromEntries(symbols.map((s) => [s, 2])),
    }),
  };
}

function makeUseCases({ ratesClient = fakeRatesClient(), weatherClient } = {}) {
  return { ...createWeatherUseCases({ weatherClient }), ...createCurrencyUseCases({ ratesClient }) };
}

test('UC-2 getCurrentWeather: нормализует город и проверяет ввод', async () => {
  const asked = [];
  const { getCurrentWeather } = makeUseCases({
    weatherClient: { getCurrent: async (city) => (asked.push(city), { city }) },
  });
  assert.deepEqual(await getCurrentWeather({ city: '  Нижний   Новгород ' }), { city: 'Нижний Новгород' });
  assert.deepEqual(asked, ['Нижний Новгород']);
  await assert.rejects(getCurrentWeather({ city: '  ' }), ValidationError);
  await assert.rejects(getCurrentWeather({ city: 'x'.repeat(101) }), ValidationError);
});

test('UC-3 convertCurrency', async () => {
  const { convertCurrency } = makeUseCases();
  const r = await convertCurrency({ amount: '10,5', from: 'usd', to: 'eur' });
  assert.deepEqual(r.results, [{ currency: 'EUR', rate: 2, value: 21 }]);

  const many = await convertCurrency({ amount: 1, from: 'USD' });
  assert.deepEqual(many.results.map((x) => x.currency), ['EUR', 'GBP', 'JPY']);

  await assert.rejects(convertCurrency({ amount: '-1', from: 'USD' }), ValidationError);
  await assert.rejects(convertCurrency({ amount: 'abc', from: 'USD' }), ValidationError);
  await assert.rejects(convertCurrency({ amount: 1, from: 'US' }), ValidationError);
  await assert.rejects(convertCurrency({ amount: 1, from: 'RUB' }), NotFoundError);
});

test('UC-4 listCurrencies + общий кеш справочника валют', async () => {
  const ratesClient = fakeRatesClient();
  const { listCurrencies, convertCurrency } = makeUseCases({ ratesClient });
  assert.deepEqual(await listCurrencies(), ['EUR', 'GBP', 'JPY', 'USD']);
  await convertCurrency({ amount: 1, from: 'USD', to: 'EUR' });
  assert.equal(ratesClient.calls.currencies, 1);
});

test('commandController: команды попадают в свои юзкейсы, ошибки экранируются', async () => {
  const sent = [];
  const handle = createCommandController({
    telegram: { sendMessage: async (chatId, text) => sent.push({ chatId, text }) },
    useCases: makeUseCases({
      weatherClient: { getCurrent: async () => { throw new NotFoundError('Город «<b>» не найден.'); } },
    }),
    logger: { info() {}, warn() {}, error() {} },
  });
  const msg = (text) => ({ update_id: 1, message: { message_id: 1, text, chat: { id: 42, type: 'private' } } });

  await handle(msg('/convert 100 USD to EUR')); // UC-3
  assert.match(sent.at(-1).text, /200 EUR/);

  await handle(msg('/convert')); // UC-4
  assert.match(sent.at(-1).text, /EUR, GBP, JPY, USD/);

  await handle(msg('/weather <b>')); // UC-2
  assert.match(sent.at(-1).text, /&lt;b&gt;/);

  await handle(msg('/start')); // UC-1
  assert.match(sent.at(-1).text, /\/weather/);

  await handle(msg('/unknown'));
  assert.match(sent.at(-1).text, /\/start/);
});
