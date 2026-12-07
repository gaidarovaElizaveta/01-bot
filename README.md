# 01-bot

Telegram-бот: погода ([WeatherAPI.com](https://www.weatherapi.com/)), конвертация валют ([Frankfurter](https://frankfurter.dev/)),
шутки ([JokeAPI](https://v2.jokeapi.dev/)) и фото собак ([Dog CEO](https://dog.ceo/dog-api/)).
Работает локально, Telegram достучивается до него через SSH-туннель [localhost.run](https://localhost.run).

Документация — [docs](docs/README.md): спецификации в [docs/specs](docs/specs/README.md), диаграммы C4 и юзкейсов (Mermaid + SVG) в [docs/diagrams](docs/diagrams/README.md).

## Команды

| Команда | Пример |
|---|---|
| `/start` | список возможностей |
| `/weather <город>` | `/weather Санкт-Петербург` |
| `/convert <сумма> <из> [в]` | `/convert 100 USD EUR`, `/convert 50 EUR` (к нескольким популярным), `/convert` — список валют |
| `/joke [категория]` | `/joke`, `/joke programming` (Misc, Programming, Pun, Spooky, Christmas…) |
| `/dog` | случайное фото собаки |

Frankfurter берёт курсы ЕЦБ: обновляются раз в рабочий день, **RUB не поддерживается**.

## Требования

- Node.js ≥ 22.9, зависимости: [Hono](https://hono.dev/) и `@hono/node-server` — `npm install`
- `ssh` для туннеля (есть в macOS)
- секреты в переменных окружения. Локально — файл `.env` (в `.gitignore`), образец — [.env.example](.env.example):

```bash
cp .env.example .env && chmod 600 .env
```

  Заполните `TELEGRAM_TOKEN`, `WEATHER_API_KEY` и `WEBHOOK_SECRET`. Сгенерировать `WEBHOOK_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

npm-скрипты загружают `.env` сами (`node --env-file-if-exists=.env`); переменные, уже заданные в окружении, важнее.

## Запуск

Терминал 1 — сервер:

```bash
npm start
```

Терминал 2 — туннель + автоматическая регистрация webhook (Ctrl+C снимает webhook):

```bash
npm run tunnel
```

Готово — пишите боту.

Адрес `xxx.lhr.life` периодически меняется — скрипт замечает это и перерегистрирует webhook сам.

## Деплой на Render

На хостинге туннель и `.env` не нужны: переменные задаются в настройках сервиса, а webhook бот регистрирует сам при старте.

Web Service на [render.com](https://render.com):

| Настройка | Значение |
|---|---|
| Build Command | `npm ci` |
| Start Command | `npm start` |
| Health Check Path | `/health` |

Environment (Settings → Environment):

| Переменная | Значение |
|---|---|
| `TELEGRAM_TOKEN` | токен бота |
| `WEATHER_API_KEY` | ключ WeatherAPI |
| `WEBHOOK_SECRET` | любой секрет 32–256 символов `A-Z a-z 0-9 _ -` (генерация — выше) |
| `PUBLIC_URL` | `https://zero1-bot.onrender.com` |
| `HOST` | `0.0.0.0` — иначе Render не увидит открытый порт |

`PORT` Render задаёт сам. При старте в логе должно появиться `Webhook зарегистрирован: https://…/telegram/webhook`.

Бесплатный инстанс засыпает без запросов; первое сообщение будит его (до ~1 мин), Telegram повторит доставку сам.
Пока бот работает на Render, не запускайте локально `npm run tunnel`: туннель перенаправит webhook на себя, а при остановке снимет его.

## Прочее

```bash
npm test                 # тесты: безопасность, юзкейсы, команды, старт без обязательных переменных
npm run docs:diagrams    # перегенерировать SVG диаграмм (C4 и юзкейсы) из docs/diagrams/*/*.md
npm run webhook:info     # что Telegram знает о webhook (last_error_message и т.п.)
npm run webhook:delete   # снять webhook вручную
npm run webhook:set -- https://<адрес>   # зарегистрировать вручную
```

Необязательные переменные окружения: `PORT` (3000), `HOST` (127.0.0.1), `TUNNEL_VERBOSE=1` — показывать вывод ssh-туннеля,
`PUBLIC_URL` — публичный https-адрес сервиса (бот сам регистрирует webhook при старте), `JOKE_API_URL`, `DOG_API_URL` — адреса JokeAPI и Dog CEO (например, чтобы проверить ответ при недоступном сервисе).

## Структура

```
src/
  index.mjs                 composition root
  config.mjs                конфиг из переменных окружения
  presentation/             слой представления
    http/app.mjs            Hono-приложение: webhook (секрет → JSON → лимит → 200), /health
    http/security.mjs       проверка secret token, дедупликация update_id
    telegram/commandController.mjs  controller: команда → юзкейс, ответ, ошибки
    telegram/presenter.mjs          presenter: результат юзкейса → HTML-текст
    telegram/parseCommand.mjs       разбор текста команды
  business/                 бизнес-слой, юзкейсы — функции
    weather.mjs             UC-2 getCurrentWeather
    currency.mjs            UC-3 convertCurrency, UC-4 listCurrencies (+ кеш справочника валют)
    joke.mjs                UC-5 getJoke
    dog.mjs                 UC-6 getRandomDogPhoto
  data/                     слой данных: клиенты WeatherAPI, Frankfurter, JokeAPI, Dog CEO, Telegram
  shared/                   ошибки, логгер
scripts/                    туннель localhost.run, управление webhook, рендер диаграмм
test/
```
