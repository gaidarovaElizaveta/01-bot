/**
 * Presenter (слой представления): превращает результаты юзкейсов
 * в текст сообщений Telegram (parse_mode: HTML).
 * Любые данные извне (ввод пользователя, ответы API) проходят через escapeHtml.
 */
export function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

const num = (value, maxFractionDigits = 2) =>
  new Intl.NumberFormat('ru-RU', { maximumFractionDigits: maxFractionDigits }).format(value);

const signed = (value) => `${value > 0 ? '+' : ''}${num(value, 1)}`;

export function formatStart(firstName) {
  const hello = firstName ? `Привет, ${escapeHtml(firstName)}!` : 'Привет!';
  return [
    `${hello} Я умею:`,
    '',
    '🌤 <b>/weather</b> <i>город</i> — текущая погода',
    '   например: <code>/weather Москва</code>',
    '',
    '💱 <b>/convert</b> <i>сумма</i> <i>валюта</i> [<i>валюта</i>] — конвертация по курсу ЕЦБ',
    '   например: <code>/convert 100 USD EUR</code> или <code>/convert 50 EUR</code>',
  ].join('\n');
}

/** @param {import('../../data/weatherApiClient.mjs').Weather} w */
export function formatWeather(w) {
  const place = [w.city, w.region, w.country].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i);
  return [
    `📍 <b>${escapeHtml(place.join(', '))}</b>`,
    `🕒 Местное время: ${escapeHtml(w.localTime)}`,
    '',
    `🌡 ${signed(w.temperatureC)} °C, ощущается как ${signed(w.feelsLikeC)} °C`,
    `☁️ ${escapeHtml(w.condition)}`,
    `💧 Влажность: ${num(w.humidity, 0)}%`,
    `💨 Ветер: ${num(w.windKph / 3.6, 1)} м/с`,
    `🧭 Давление: ${num(w.pressureMb * 0.750062, 0)} мм рт. ст.`,
  ].join('\n');
}

/** @param {import('../../business/currency.mjs').Conversion} c */
export function formatConversion(c) {
  const lines = c.results.map(
    (r) => `<b>${num(r.value)} ${r.currency}</b>  <i>(1 ${c.from} = ${num(r.rate, 4)} ${r.currency})</i>`,
  );
  return [
    `💱 ${num(c.amount)} ${c.from} =`,
    ...lines,
    ...(c.date ? ['', `Курс ЕЦБ на ${escapeHtml(c.date)}`] : []),
  ].join('\n');
}

export function formatConvertHelp(currencies) {
  return [
    'Формат: <code>/convert сумма ИЗ [В]</code>',
    'например: <code>/convert 100 USD EUR</code>',
    'Без второй валюты покажу курс к нескольким популярным.',
    '',
    `Поддерживаемые валюты: ${currencies.map(escapeHtml).join(', ')}`,
  ].join('\n');
}
