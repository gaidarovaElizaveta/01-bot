# 01-bot

Telegram-бот: погода ([WeatherAPI.com](https://www.weatherapi.com/)) и конвертация валют ([Frankfurter](https://frankfurter.dev/)).
Работает локально, Telegram достучивается до него через туннель: localhost.run (по умолчанию) или Cloudflare Tunnel.

Архитектура (C4, слои, безопасность): [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)

## Команды

| Команда | Пример |
|---|---|
| `/start` | список возможностей |
| `/weather <город>` | `/weather Санкт-Петербург` |
| `/convert <сумма> <из> [в]` | `/convert 100 USD EUR`, `/convert 50 EUR` (к нескольким популярным), `/convert` — список валют |

Frankfurter берёт курсы ЕЦБ: обновляются раз в рабочий день, **RUB не поддерживается**.

## Требования

- Node.js ≥ 20, зависимости: [Hono](https://hono.dev/) и `@hono/node-server` — `npm install`
- для туннеля по умолчанию (localhost.run) — только `ssh`, он есть в macOS
- для Cloudflare — `cloudflared`: `brew install cloudflared`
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

### Какой туннель выбрать

| | `localhost.run` (по умолчанию) | `cloudflare` |
|---|---|---|
| Запуск | `npm start` + `npm run tunnel` | `TUNNEL=cloudflare npm start` + `TUNNEL=cloudflare npm run tunnel` |
| Что нужно | ssh | cloudflared, открытый исходящий порт 7844 |
| Проверка IP Telegram | **нет** — туннель не сообщает реальный IP, заголовки клиента подделываются | да, по `CF-Connecting-IP` |
| Адрес | `*.lhr.life`, периодически меняется (webhook перерегистрируется сам) | `*.trycloudflare.com`, новый при каждом запуске |

`TUNNEL` должен быть одинаковым для сервера и туннеля: от него зависит, включается ли проверка IP.
В сетях, где режут Cloudflare Tunnel (TLS-рукопожатие на порт 7844 обрывается), используйте localhost.run.

## Прочее

```bash
npm test                 # юнит-тесты (безопасность, парсер, сервисы)
npm run webhook:info     # что Telegram знает о webhook (last_error_message и т.п.)
npm run webhook:delete   # снять webhook вручную
npm run webhook:set -- https://<адрес>   # зарегистрировать вручную
```

Переменные окружения (необязательно): `TUNNEL` (`localhost.run` | `cloudflare`), `PORT` (3000), `HOST` (127.0.0.1),
`WEBHOOK_SECRET` (иначе генерируется в `.webhook-secret`), `TELEGRAM_IP_CHECK=false` — отключить проверку IP Telegram
(только для отладки), `TUNNEL_VERBOSE=1` — показывать вывод туннеля, `TUNNEL_PROTOCOL=quic` — QUIC для cloudflared.

## Структура

```
src/
  index.mjs                 composition root
  config.mjs                конфиг и секреты
  presentation/             слой представления
    http/app.mjs            Hono-приложение: заголовки, /health, роуты
    http/routes/            Hono-роут webhook Telegram
    http/middleware/        telegramAuth — проверка подлинности
    http/security.mjs       чистые функции: secret token, IP Telegram, дедуп
    http/server.mjs         адаптер Node (@hono/node-server)
    telegram/               разбор команд, ответы, форматирование
  business/                 бизнес-слой: weatherService, currencyService
  data/                     слой данных: клиенты WeatherAPI, Frankfurter, Telegram
  shared/                   ошибки, логгер
scripts/                    tunnel, управление webhook
test/
```
