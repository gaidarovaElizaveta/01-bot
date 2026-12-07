/**
 * Слой данных: Telegram Bot API (исходящие вызовы).
 * Документация: https://core.telegram.org/bots/api
 */
import { requestJson } from './httpClient.mjs';

export function createTelegramClient({ token, timeoutMs }) {
  const baseUrl = `https://api.telegram.org/bot${token}`;

  async function call(method, params = {}) {
    try {
      const data = await requestJson(`${baseUrl}/${method}`, { method: 'POST', body: params, timeoutMs });
      return data.result;
    } catch (err) {
      // У Telegram в description понятная причина ("chat not found", "bad webhook: ...").
      if (err.data?.description) err.message = `Telegram ${method}: ${err.data.description}`;
      throw err;
    }
  }

  return {
    sendMessage: (chatId, text, extra = {}) =>
      call('sendMessage', {
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
        ...extra,
      }),
    /** Фото по URL: Telegram сам скачивает картинку и показывает её в чате. */
    sendPhoto: (chatId, photoUrl, extra = {}) => call('sendPhoto', { chat_id: chatId, photo: photoUrl, ...extra }),
    getMe: () => call('getMe'),
    setWebhook: (params) => call('setWebhook', params),
    deleteWebhook: (params) => call('deleteWebhook', params),
    getWebhookInfo: () => call('getWebhookInfo'),
    setMyCommands: (commands) => call('setMyCommands', { commands }),
  };
}
