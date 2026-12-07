/**
 * Presenter команды /start (/help) — UC-1. Только возвращает строки.
 */
import { escapeHtml } from '../html.mjs';

export const startPresenter = {
  /** Приветствие (ТЗ 04-dog, FR-3). */
  greeting(firstName) {
    const hello = firstName ? `👋 Привет, ${escapeHtml(firstName)}!` : '👋 Привет!';
    return [
      `${hello} Я умею конвертировать валюты, показывать погоду, шутить и присылать фото собак.`,
      'Попробуй, например:',
      '/convert 100 USD EUR',
      '/weather Минск',
      '/joke programming',
      '/dog',
    ].join('\n');
  },
};
