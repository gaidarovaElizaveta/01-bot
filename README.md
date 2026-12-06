# 01-bot

Telegram-бот: погода ([WeatherAPI.com](https://www.weatherapi.com/)) и конвертация валют ([Frankfurter](https://frankfurter.dev/)).
Работает локально, Telegram достучивается до него через SSH-туннель [localhost.run](https://localhost.run).

Архитектура: диаграммы C4 (Mermaid + SVG) — [docs/C4](docs/C4/README.md), слои и безопасность — [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)

## Команды

| Команда | Пример |
|---|---|
| `/start` | список возможностей |
| `/weather <город>` | `/weather Санкт-Петербург` |
| `/convert <сумма> <из> [в]` | `/convert 100 USD EUR`, `/convert 50 EUR` (к нескольким популярным), `/convert` — список валют |

Frankfurter берёт курсы ЕЦБ: обновляются раз в рабочий день, **RUB не поддерживается**.

## Требования

- Node.js ≥ 20, зависимости: [Hono](https://hono.dev/) и `@hono/node-server` — `npm install`
- `ssh` для туннеля (есть в macOS)
- `token.mjs` в корне (в `.gitignore`):

```js
export const TELEGRAM_TOKEN = "…"
export const WEATHER_API_KEY = "…"
```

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

## Прочее

```bash
npm test                 # юнит-тесты (безопасность, парсер, сервисы)
npm run docs:c4          # перегенерировать SVG диаграмм C4 из docs/C4/*.md
npm run webhook:info     # что Telegram знает о webhook (last_error_message и т.п.)
npm run webhook:delete   # снять webhook вручную
npm run webhook:set -- https://<адрес>   # зарегистрировать вручную
```

Переменные окружения (необязательно): `PORT` (3000), `HOST` (127.0.0.1), `WEBHOOK_SECRET`
(иначе генерируется в `.webhook-secret`), `TUNNEL_VERBOSE=1` — показывать вывод ssh-туннеля.

## Структура

```
src/
  index.mjs                 composition root
  config.mjs                конфиг и секреты
  presentation/             слой представления
    http/app.mjs            Hono-приложение: webhook (секрет → JSON → лимит → 200), /health
    http/security.mjs       проверка secret token, дедупликация update_id
    telegram/commandController.mjs  controller: команда → юзкейс, ответ, ошибки
    telegram/presenter.mjs          presenter: результат юзкейса → HTML-текст
    telegram/parseCommand.mjs       разбор текста команды
  business/                 бизнес-слой, юзкейсы — функции
    weather.mjs             UC-2 getCurrentWeather
    currency.mjs            UC-3 convertCurrency, UC-4 listCurrencies (+ кеш справочника валют)
  data/                     слой данных: клиенты WeatherAPI, Frankfurter, Telegram
  shared/                   ошибки, логгер
scripts/                    туннель localhost.run, управление webhook, рендер C4
test/
```
