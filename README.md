# 01-bot

Telegram-бот: погода ([WeatherAPI.com](https://www.weatherapi.com/)), конвертация валют ([Frankfurter](https://frankfurter.dev/)),
шутки ([JokeAPI](https://v2.jokeapi.dev/)) и фото собак ([Dog CEO](https://dog.ceo/dog-api/)).
Продакшен — [Render](https://render.com) (`https://zero1-bot.onrender.com`, проверка: [/health](https://zero1-bot.onrender.com/health)).
Локально Telegram достучивается до бота через SSH-туннель [localhost.run](https://localhost.run).

Документация — [docs](docs/README.md): спецификации и ТЗ в [docs/specs](docs/specs/README.md), юзкейсы и сценарии в [docs/use-cases](docs/use-cases/1-use-cases.md),
диаграммы C4 и deployment (Mermaid + SVG) в [docs/diagrams](docs/diagrams/README.md). Правила проекта (слои, presenter'ы, как добавить команду) — [AGENTS.md](AGENTS.md).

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

Настройки этой машины — в `.env.local` (тоже в `.gitignore`), например:

```bash
printf 'HOST=127.0.0.1\nPORT=3000\nPUBLIC_URL=\n' > .env.local
```

`PUBLIC_URL=` пустой локально специально: иначе локальный запуск перерегистрирует webhook Render на себя.

npm-скрипты загружают оба файла сами (`node --env-file-if-exists=.env --env-file-if-exists=.env.local`).
Приоритет: окружение shell / Render → `.env.local` → `.env`. Без обязательной переменной бот не стартует:
`✖ Ошибка конфигурации: …`, код выхода 1.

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

Сервис описан в [render.yaml](render.yaml) (Blueprint): `npm ci`, `npm start`, health check `/health`,
`HOST=0.0.0.0`, `PUBLIC_URL`, Node 24. `buildFilter` пересобирает сервис только при изменении `src/**`,
`package.json`, `package-lock.json`, `render.yaml` — правки документации и тестов не деплоятся.
Деплой — push в ветку `week2` (autoDeploy).

На хостинге туннель и `.env` не нужны: webhook бот регистрирует сам при старте.
Секреты в `render.yaml` не пишутся (`sync: false`) — их задают в Dashboard → Environment:

| Переменная | Значение |
|---|---|
| `TELEGRAM_TOKEN` | токен бота |
| `WEATHER_API_KEY` | ключ WeatherAPI |
| `WEBHOOK_SECRET` | любой секрет 32–256 символов `A-Z a-z 0-9 _ -` (генерация — выше) |
| `PUBLIC_URL`, `HOST` | уже в `render.yaml` (`https://zero1-bot.onrender.com`, `0.0.0.0` — иначе Render не увидит порт) |

`PORT` Render задаёт сам. `GET /health` → `200 {"status":"ok"}`. При старте в логе должно появиться `Webhook зарегистрирован: https://…/telegram/webhook`.

Бесплатный инстанс засыпает без запросов; первое сообщение будит его (до ~1 мин), Telegram повторит доставку сам.
Пока бот работает на Render, не запускайте локально `npm run tunnel`: туннель перенаправит webhook на себя, а при остановке снимет его.

## Прочее

```bash
npm test                 # тесты: безопасность, юзкейсы, команды, старт без переменных, правило слоёв
npm run docs:diagrams    # перегенерировать SVG диаграмм (C4 и юзкейсы) из docs/diagrams/*/*.md и docs/use-cases/*.md
npm run webhook:info     # что Telegram знает о webhook (last_error_message и т.п.)
npm run webhook:delete   # снять webhook вручную
npm run webhook:set -- https://<адрес>   # зарегистрировать вручную
```

Необязательные переменные окружения: `PORT` (3000), `HOST` (127.0.0.1), `TUNNEL_VERBOSE=1` — показывать вывод ssh-туннеля,
`PUBLIC_URL` — публичный https-адрес сервиса (бот сам регистрирует webhook при старте), `JOKE_API_URL`, `DOG_API_URL` — адреса JokeAPI и Dog CEO (например, чтобы проверить ответ при недоступном сервисе).

## Структура

```
src/
  index.mjs                 composition root: сборка слоёв, запуск сервера
  config.mjs                конфиг из переменных окружения, падение на старте без обязательных
  presentation/             HTTP и Telegram: всё, что знает про формат входа и выхода
    http/app.mjs            Hono: webhook (секрет → JSON → лимит → 200), GET /health
    http/security.mjs       проверка secret token, дедупликация update_id
    telegram/commandController.mjs  команда → юзкейс, отправка ответа (sendMessage / sendPhoto)
    telegram/parseCommand.mjs       разбор текста команды и аргументов /convert
    telegram/webhookSetup.mjs       регистрация webhook по PUBLIC_URL
    telegram/presenters/            тексты ответов: <команда>Presenter.mjs
  application/              юзкейсы: один файл — одна задача пользователя
    showHelp.mjs            UC-1
    getCurrentWeather.mjs   UC-2
    convertCurrency.mjs     UC-3
    listCurrencies.mjs      UC-4
    currencyCatalog.mjs     общий кеш справочника валют для UC-3 и UC-4
    getJoke.mjs             UC-5
    getRandomDogPhoto.mjs   UC-6
    reply.mjs               Reply ({ text } / { photo }) и presentErrors
  adapters/                 клиенты WeatherAPI, Frankfurter, JokeAPI, Dog CEO, Telegram; httpClient
  shared/                   AppError + ErrorCode, логгер, типы моделей
scripts/                    туннель localhost.run, управление webhook, рендер диаграмм
test/                       node:test, включая architecture.test.mjs (правило зависимостей слоёв)
docs/specs/                 ТЗ и спецификации
docs/use-cases/             юзкейсы, сценарии успеха и отказа
docs/diagrams/c4/           C4: контекст, контейнеры, компоненты по юзкейсам, deployment, динамика
render.yaml                 описание сервиса Render
AGENTS.md                   правила проекта для людей и агентов
```

## Ручная проверка

Сообщение боту в личке → ожидаемый ответ. Проверки «сервис недоступен» — с неверным адресом API
(`JOKE_API_URL` / `DOG_API_URL` в Environment, после проверки вернуть) или локально.

Статусы: ✅ проверено · ⏳ ещё не проверено.

| # | Сообщение | Ожидаемый ответ | ТЗ | Статус |
|---|---|---|---|---|
| 1 | `/start` | 👋 Привет, <имя>! Я умею конвертировать валюты, показывать погоду, шутить и присылать фото собак. + 4 примера | 04-dog FR-3, AC-7; 03-joke AC-9 | ⏳ |
| 2 | `привет` | «Рад буду помочь, выбери команду:» и список `/start`, `/convert`, `/weather`, `/joke`, `/dog` | 03-joke AC-10, 04-dog AC-8 | ⏳ |
| 3 | `/weather Минск` | 📍 Минск…, местное время, температура, влажность, ветер, давление | UC-2; 03-joke AC-11 | ⏳ |
| 4 | `/weather` | ⚠️ Укажи город, например: /weather Москва | UC-2 | ⏳ |
| 5 | `/weather Qwertyuiopasdf` | ⚠️ Город «Qwertyuiopasdf» не найден. | UC-2 | ⏳ |
| 6 | `/convert 100 USD EUR` | 💱 100 USD = **… EUR** (курс), «Курс ЕЦБ на <дата>» | UC-3 | ⏳ |
| 7 | `/convert 10,5 usd в gbp` | 💱 10,5 USD = **… GBP** — запятая и `в` понимаются | UC-3 | ⏳ |
| 8 | `/convert 100 RUB` | ⚠️ Валюта RUB не поддерживается. Отправь /convert без аргументов — покажу список. | UC-3 | ⏳ |
| 9 | `/convert -5 USD` | ⚠️ Сумма должна быть положительным числом… | UC-3 | ⏳ |
| 10 | `/convert` | Формат команды и «Поддерживаемые валюты: …» | UC-4 | ⏳ |
| 11 | `/joke` | 😄 шутка на английском (любая категория) | 03-joke AC-1 | ⏳ |
| 12 | `/joke programming` | 😄 шутка из Programming; у двухчастной — завязка, пустая строка, развязка | AC-2, AC-4 | ⏳ |
| 13 | `/Joke@<имя_бота> PROGRAMMING` в группе | шутка из Programming — регистр и упоминание бота не мешают | AC-3 | ⏳ |
| 14 | `/joke foo` | ❌ Не нашёл шуток в категории «foo». + подсказка формата | AC-6 | ⏳ |
| 15 | `/joke programming please` | 🤔 Не понял запрос. + подсказка формата | AC-7 | ⏳ |
| 16 | `/joke` при неверном `JOKE_API_URL` | ⚠️ Сервис шуток сейчас недоступен, попробуй позже. | AC-8 | ⏳ |
| 17 | `/dog` | фото собаки картинкой, без подписи | 04-dog AC-1 | ⏳ |
| 18 | `/dog` ещё раз | другое фото | AC-2 | ⏳ |
| 19 | `/dog пожалуйста` | фото — слова игнорируются | AC-4 | ⏳ |
| 20 | `/Dog@<имя_бота>` в группе | фото собаки | AC-3 | ⏳ |
| 21 | `привет` в группе | бот молчит (решение D-8 в AGENTS.md) | D-8 | ⏳ |
| 22 | `/dog` при неверном `DOG_API_URL` | ⚠️ Сервис с фото собак сейчас недоступен, попробуй позже. | AC-5 | ⏳ |
| 23 | Telegram не скачал картинку | ⚠️ Не получилось отправить фото, попробуй ещё раз. — вручную не воспроизвести, проверено тестом `test/joke-dog.test.mjs` | AC-6 | ✅ тест |
| 24 | `GET https://zero1-bot.onrender.com/health` | `200 {"status":"ok"}` | деплой | ⏳ |
| 25 | `POST /telegram/webhook` без secret token | `401` | security.md | ⏳ |
