/**
 * Controller (слой представления): принимает Update от Telegram, решает,
 * какой юзкейс бизнес-слоя вызвать, и отправляет ответ, оформленный presenter'ом.
 * Ничего не знает о WeatherAPI/Frankfurter.
 */
import { AppError, NotFoundError, ValidationError } from '../../shared/errors.mjs';
import { parseCommand } from './parseCommand.mjs';
import {
  escapeHtml,
  formatConversion,
  formatConvertHelp,
  formatStart,
  formatWeather,
} from './presenter.mjs';

// Список для меню команд в Telegram (setMyCommands).
export const BOT_COMMANDS = [
  { command: 'start', description: 'Что умеет бот' },
  { command: 'weather', description: 'Погода: /weather Москва' },
  { command: 'convert', description: 'Валюты: /convert 100 USD EUR' },
];

/**
 * Команда → юзкейс. Каждая команда только разбирает аргументы, вызывает
 * ровно один юзкейс (функцию) бизнес-слоя и форматирует результат.
 *
 *   /start, /help              → UC-1 showHelp           (только представление)
 *   /weather <город>           → UC-2 getCurrentWeather  (business/weather.mjs)
 *   /convert <сумма> <из> [в]  → UC-3 convertCurrency    (business/currency.mjs)
 *   /convert                   → UC-4 listCurrencies     (business/currency.mjs)
 *
 * @param {object} deps
 * @param {{ getCurrentWeather, convertCurrency, listCurrencies }} deps.useCases
 */
export function createCommandController({ telegram, useCases, logger, botUsername = null }) {
  const { getCurrentWeather, convertCurrency, listCurrencies } = useCases;

  // UC-1 showHelp: бизнес-логики нет — статический текст.
  const showHelp = async (_cmd, message) => formatStart(message.from?.first_name);


  //роутинг команд: команда → функция, которая вызывает юзкейс и форматирует результат.
  const commands = {
    start: showHelp,
    help: showHelp,

    // UC-2 getCurrentWeather
    weather: async ({ argsText }) => formatWeather(await getCurrentWeather({ city: argsText })),


    // UC-4 listCurrencies
    convert: async ({ args }) => {
      // UC-4 listCurrencies
      if (args.length === 0) return formatConvertHelp(await listCurrencies());

      // UC-3 convertCurrency. Допускаем «/convert 100 USD to EUR» и «/convert 100 USD в EUR».
      const [amount, from, ...rest] = args;
      const to = rest.filter((w) => !/^(to|в|in)$/i.test(w))[0];
      return formatConversion(await convertCurrency({ amount, from, to }));
    },
  };

  return async function handleUpdate(update) {
    const message = update.message;
    if (!message?.text || !message.chat) return;

    const cmd = parseCommand(message.text);
    // В группах реагируем только на команды, адресованные нам.
    if (cmd?.mention && botUsername && cmd.mention.toLowerCase() !== botUsername.toLowerCase()) return;

    const isPrivate = message.chat.type === 'private';
    const handler = cmd && Object.hasOwn(commands, cmd.command) ? commands[cmd.command] : null;
    if (!handler) {
      if (isPrivate) await reply(message, 'Не знаю такой команды. Отправьте /start, чтобы увидеть список.');
      return;
    }

    let text;
    try {
      text = await handler(cmd, message);
    } catch (err) {
      if (err instanceof AppError) {
        // Ошибки ввода — норма; сбои внешних сервисов — в лог.
        if (!(err instanceof ValidationError || err instanceof NotFoundError)) logger.warn(err);
        text = `⚠️ ${escapeHtml(err.userMessage)}`;
      } else {
        logger.error(`Ошибка в /${cmd.command}:`, err);
        text = '⚠️ Что-то пошло не так. Попробуйте ещё раз чуть позже.';
      }
    }
    await reply(message, text);
    logger.info(`/${cmd.command} chat=${message.chat.id}`);
  };

  function reply(message, text) {
    return telegram.sendMessage(message.chat.id, text, {
      reply_parameters: { message_id: message.message_id, allow_sending_without_reply: true },
    });
  }
}
