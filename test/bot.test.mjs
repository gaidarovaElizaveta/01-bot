import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCommand } from '../src/presentation/telegram/parseCommand.mjs';
import { createUpdateHandler } from '../src/presentation/telegram/updateHandler.mjs';
import { createCurrencyService } from '../src/business/currencyService.mjs';
import { createWeatherService } from '../src/business/weatherService.mjs';
import { NotFoundError, ValidationError } from '../src/shared/errors.mjs';

test('parseCommand', () => {
  assert.deepEqual(parseCommand('/weather  Нижний Новгород '), {
    command: 'weather', mention: null, argsText: 'Нижний Новгород', args: ['Нижний', 'Новгород'],
  });
  assert.equal(parseCommand('/Convert@my_bot 100 usd').mention, 'my_bot');
  assert.equal(parseCommand('/convert@my_bot 100 usd').command, 'convert');
  assert.equal(parseCommand('привет'), null);
});

const ratesClient = {
  getCurrencies: async () => ({ USD: 'Dollar', EUR: 'Euro', GBP: 'Pound', JPY: 'Yen' }),
  getLatestRates: async (base, symbols) => ({
    base, date: '2026-12-03', rates: Object.fromEntries(symbols.map((s) => [s, 2])),
  }),
};

test('currencyService.convert', async () => {
  const svc = createCurrencyService({ ratesClient });
  const r = await svc.convert({ amount: '10,5', from: 'usd', to: 'eur' });
  assert.deepEqual(r.results, [{ currency: 'EUR', rate: 2, value: 21 }]);

  const many = await svc.convert({ amount: 1, from: 'USD' });
  assert.deepEqual(many.results.map((x) => x.currency), ['EUR', 'GBP', 'JPY']);

  await assert.rejects(svc.convert({ amount: '-1', from: 'USD' }), ValidationError);
  await assert.rejects(svc.convert({ amount: 'abc', from: 'USD' }), ValidationError);
  await assert.rejects(svc.convert({ amount: 1, from: 'US' }), ValidationError);
  await assert.rejects(svc.convert({ amount: 1, from: 'RUB' }), NotFoundError);
});

test('weatherService: пустой город — ошибка ввода', async () => {
  const svc = createWeatherService({ weatherClient: { getCurrent: async () => assert.fail() } });
  await assert.rejects(svc.getCurrentWeather('  '), ValidationError);
});

test('updateHandler: ответ на /convert и экранирование ошибок', async () => {
  const sent = [];
  const handle = createUpdateHandler({
    telegram: { sendMessage: async (chatId, text) => sent.push({ chatId, text }) },
    weatherService: { getCurrentWeather: async () => { throw new NotFoundError('Город «<b>» не найден.'); } },
    currencyService: createCurrencyService({ ratesClient }),
    logger: { info() {}, warn() {}, error() {} },
  });
  const msg = (text) => ({ update_id: 1, message: { message_id: 1, text, chat: { id: 42, type: 'private' } } });

  await handle(msg('/convert 100 USD to EUR'));
  assert.match(sent.at(-1).text, /200 EUR/);

  await handle(msg('/weather <b>'));
  assert.match(sent.at(-1).text, /&lt;b&gt;/);

  await handle(msg('/unknown'));
  assert.match(sent.at(-1).text, /\/start/);
});
