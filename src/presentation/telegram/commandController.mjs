/**
 * Controller (слой представления): принимает Update от Telegram, решает,
 * какой юзкейс бизнес-слоя вызвать, и отправляет ответ, оформленный presenter'ом.
 * Ничего не знает о WeatherAPI, Frankfurter, JokeAPI и Dog CEO.
 */
import { AppError, NotFoundError, ValidationError } from '../../shared/errors.mjs';
import { parseCommand } from './parseCommand.mjs';
import {
  escapeHtml,
  formatConversion,
  formatConvertHelp,
  formatDefault,
  formatJoke,
  formatJokeHelp,
  formatStart,
  formatWeather,
} from './presenter.mjs';

// Список для меню команд в Telegram (setMyCommands).
export const BOT_COMMANDS = [
  { command: 'start', description: 'Что умеет бот' },
  { command: 'weather', description: 'Погода: /weather Минск' },
  { command: 'convert', description: 'Валюты: /convert 100 USD EUR' },
  { command: 'joke', description: 'Шутка: /joke programming' },
  { command: 'dog', description: 'Случайное фото собаки' },
];

const PHOTO_SEND_FAILED = '⚠️ Не получилось отправить фото, попробуй ещё раз.';

/**
 * Команда → юзкейс. Каждая команда только разбирает аргументы, вызывает
 * ровно один юзкейс (функцию) бизнес-слоя и форматирует результат.
 *
 *   /start, /help              → UC-1 showHelp           (только представление)
 *   /weather <город>           → UC-2 getCurrentWeather  (business/weather.mjs)
 *   /convert <сумма> <из> [в]  → UC-3 convertCurrency    (business/currency.mjs)
 *   /convert                   → UC-4 listCurrencies     (business/currency.mjs)
 *   /joke [категория]          → UC-5 getJoke            (business/joke.mjs)
 *   /dog                       → UC-6 getRandomDogPhoto  (business/dog.mjs)
 *
 * Обработчик команды возвращает HTML-текст или { photo: url } — тогда ответ уходит картинкой.
 *
 * @param {object} deps
 * @param {{ getCurrentWeather, convertCurrency, listCurrencies, getJoke, getRandomDogPhoto }} deps.useCases
 */
export function createCommandController({ telegram, useCases, logger, botUsername = null }) {
  const { getCurrentWeather, convertCurrency, listCurrencies, getJoke, getRandomDogPhoto } = useCases;

  // UC-1 showHelp: бизнес-логики нет — статический текст.
  const showHelp = async (_cmd, message) => formatStart(message.from?.first_name);

  //роутинг команд: команда → функция, которая вызывает юзкейс и форматирует результат.
  const commands = {
    start: showHelp,
    help: showHelp,

    // UC-2 getCurrentWeather
    weather: async ({ argsText }) => formatWeather(await getCurrentWeather({ city: argsText })),

    convert: async ({ args }) => {
      // UC-4 listCurrencies
      if (args.length === 0) return formatConvertHelp(await listCurrencies());

      // UC-3 convertCurrency. Допускаем «/convert 100 USD to EUR» и «/convert 100 USD в EUR».
      const [amount, from, ...rest] = args;
      const to = rest.filter((w) => !/^(to|в|in)$/i.test(w))[0];
      return formatConversion(await convertCurrency({ amount, from, to }));
    },

    // UC-5 getJoke. Ошибка ввода или «не нашёл» — с подсказкой формата.
    joke: async ({ argsText }) => {
      try {
        return formatJoke(await getJoke({ category: argsText }));
      } catch (err) {
        if (err instanceof ValidationError || err instanceof NotFoundError) err.hint = formatJokeHelp();
        throw err;
      }
    },

    // UC-6 getRandomDogPhoto. Слова после /dog игнорируются.
    dog: async () => ({ photo: (await getRandomDogPhoto()).url }),
  };

  return async function handleUpdate(update) {
    const message = update.message;
    if (!message?.chat) return;

    const cmd = message.text ? parseCommand(message.text) : null;
    // В группах реагируем только на команды, адресованные нам.
    if (cmd?.mention && botUsername && cmd.mention.toLowerCase() !== botUsername.toLowerCase()) return;

    const handler = cmd && Object.hasOwn(commands, cmd.command) ? commands[cmd.command] : null;
    if (!handler) {
      // В группе молчим: чужие команды и сообщения адресованы не нам.
      if (message.chat.type === 'private') await reply(message, formatDefault());
      return;
    }

    let result;
    try {
      result = await handler(cmd, message);
    } catch (err) {
      result = errorText(err, cmd.command);
    }

    if (typeof result === 'string') {
      await reply(message, result);
    } else {
      await replyWithPhoto(message, result.photo);
    }
    logger.info(`/${cmd.command} chat=${message.chat.id}`);
  };

  function errorText(err, command) {
    if (!(err instanceof AppError)) {
      logger.error(`Ошибка в /${command}:`, err);
      return '⚠️ Что-то пошло не так. Попробуй ещё раз чуть позже.';
    }
    // Ошибки ввода — норма; сбои внешних сервисов — в лог.
    if (!(err instanceof ValidationError || err instanceof NotFoundError)) logger.warn(err);
    const text = `${err.icon} ${escapeHtml(err.userMessage)}`;
    return err.hint ? `${text}\n${err.hint}` : text;
  }

  function replyParameters(message) {
    return { reply_parameters: { message_id: message.message_id, allow_sending_without_reply: true } };
  }

  function reply(message, text) {
    return telegram.sendMessage(message.chat.id, text, replyParameters(message));
  }

  // Telegram сам скачивает картинку по URL; если не смог — сообщаем текстом.
  async function replyWithPhoto(message, photoUrl) {
    try {
      await telegram.sendPhoto(message.chat.id, photoUrl, replyParameters(message));
    } catch (err) {
      logger.warn('sendPhoto не удался:', err);
      await reply(message, PHOTO_SEND_FAILED);
    }
  }
}
