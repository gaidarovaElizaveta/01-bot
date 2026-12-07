/**
 * Presenter команды /weather — UC-2. Только возвращает строки (parse_mode: HTML).
 */
import { ErrorCode } from '../../../shared/errors.mjs';
import { escapeHtml } from '../html.mjs';
import { formatNumber, signed } from './numbers.mjs';

export const weatherPresenter = {
  /** @param {import('../../../shared/models.mjs').Weather} w */
  weather(w) {
    const place = [w.city, w.region, w.country].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i);
    return [
      `📍 <b>${escapeHtml(place.join(', '))}</b>`,
      `🕒 Местное время: ${escapeHtml(w.localTime)}`,
      '',
      `🌡 ${signed(w.temperatureC)} °C, ощущается как ${signed(w.feelsLikeC)} °C`,
      `☁️ ${escapeHtml(w.condition)}`,
      `💧 Влажность: ${formatNumber(w.humidity, 0)}%`,
      `💨 Ветер: ${formatNumber(w.windKph / 3.6, 1)} м/с`,
      `🧭 Давление: ${formatNumber(w.pressureMb * 0.750062, 0)} мм рт. ст.`,
    ].join('\n');
  },

  /** @param {import('../../../shared/errors.mjs').AppError} err */
  error(err) {
    switch (err.code) {
      case ErrorCode.CITY_REQUIRED:
        return '⚠️ Укажи город, например: /weather Москва';
      case ErrorCode.CITY_TOO_LONG:
        return '⚠️ Слишком длинное название города.';
      case ErrorCode.CITY_NOT_FOUND:
        return `⚠️ Город «${escapeHtml(err.data.city)}» не найден.`;
      default:
        return '⚠️ Сервис погоды сейчас недоступен, попробуй позже.';
    }
  },
};
