/**
 * Controller (presentation): принимает Update от Telegram, разбирает команду,
 * вызывает юзкейс команды и отправляет его ответ — текст или фото.
 * Тексты не собирает: их готовят presenter'ы (через юзкейсы или напрямую для ответов вне юзкейсов).
 */
import { parseCommand, parseConvertArgs } from './parseCommand.mjs';
import { defaultPresenter } from './presenters/defaultPresenter.mjs';
import { dogPresenter } from './presenters/dogPresenter.mjs';
import { jokePresenter } from './presenters/jokePresenter.mjs';

// Список для меню команд в Telegram (setMyCommands).
export const BOT_COMMANDS = [
  { command: 'start', description: 'Что умеет бот' },
  { command: 'weather', description: 'Погода: /weather Минск' },
  { command: 'convert', description: 'Валюты: /convert 100 USD EUR' },
  { command: 'joke', description: 'Шутка: /joke programming' },
  { command: 'dog', description: 'Случайное фото собаки' },
];

/**
 * Команда → юзкейс:
 *
 *   /start, /help              → UC-1 showHelp
 *   /weather <город>           → UC-2 getCurrentWeather
 *   /convert <сумма> <из> [в]  → UC-3 convertCurrency
 *   /convert                   → UC-4 listCurrencies
 *   /joke [категория]          → UC-5 getJoke
 *   /dog                       → UC-6 getRandomDogPhoto
 *
 * Юзкейс возвращает Reply ({ text } или { photo }), см. application/reply.mjs.
 *
 * @param {object} deps
 * @param {Record<string, Function>} deps.useCases
 */
export function createCommandController({ telegram, useCases, logger, botUsername = null }) {
  const { showHelp, getCurrentWeather, convertCurrency, listCurrencies, getJoke, getRandomDogPhoto } = useCases;

  //роутинг команд: команда → разбор аргументов и вызов юзкейса.
  const routes = {
    start: (_cmd, message) => showHelp({ firstName: message.from?.first_name }),
    help: (_cmd, message) => showHelp({ firstName: message.from?.first_name }),
    weather: ({ args }) => getCurrentWeather({ city: args.join(' ') }),
    convert: ({ args }) => (args.length === 0 ? listCurrencies() : convertCurrency(parseConvertArgs(args))),
    // Категория — одно слово; лишние слова — неверный формат (ТЗ 03-joke, FR-2.5).
    joke: ({ args }) => (args.length > 1 ? { text: jokePresenter.badRequest() } : getJoke({ category: args[0] })),
    // Слова после /dog игнорируются (ТЗ 04-dog, AC-4).
    dog: () => getRandomDogPhoto(),
  };

  return async function handleUpdate(update) {
    const message = update.message;
    if (!message?.chat) return;

    const cmd = message.text ? parseCommand(message.text) : null;
    // В группах реагируем только на команды, адресованные нам.
    if (cmd?.mention && botUsername && cmd.mention.toLowerCase() !== botUsername.toLowerCase()) return;

    const route = cmd && Object.hasOwn(routes, cmd.command) ? routes[cmd.command] : null;
    if (!route) {
      // В группе молчим: чужие команды и сообщения адресованы не нам.
      if (message.chat.type === 'private') await sendText(message, defaultPresenter.commandList());
      return;
    }

    let reply;
    try {
      reply = await route(cmd, message);
    } catch (err) {
      logger.error(`Ошибка в /${cmd.command}:`, err);
      reply = { text: defaultPresenter.unexpectedError() };
    }

    if ('photo' in reply) await sendPhoto(message, reply.photo);
    else await sendText(message, reply.text);
    logger.info(`/${cmd.command} chat=${message.chat.id}`);
  };

  function replyParameters(message) {
    return { reply_parameters: { message_id: message.message_id, allow_sending_without_reply: true } };
  }

  function sendText(message, text) {
    return telegram.sendMessage(message.chat.id, text, replyParameters(message));
  }

  // Telegram сам скачивает картинку по URL; если не смог — сообщаем текстом.
  async function sendPhoto(message, photoUrl) {
    try {
      await telegram.sendPhoto(message.chat.id, photoUrl, replyParameters(message));
    } catch (err) {
      logger.warn('sendPhoto не удался:', err);
      await sendText(message, dogPresenter.sendFailed());
    }
  }
}
