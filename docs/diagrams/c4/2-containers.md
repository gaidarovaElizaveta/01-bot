# C4 · Уровень 2 — Контейнеры

Из каких запускаемых частей состоит система и как они общаются. Не зависит от того, где система запущена:
как контейнеры размещены локально и на Render — на deployment-диаграммах
([локальная](4-1-deployment-local.md), [production](4-2-deployment-production.md)).

```mermaid
---
title: "01-bot · C4 уровень 2 · Контейнеры"
---
flowchart TB
  telegram["`**Telegram Bot API**
[Software System, внешняя]
Шлёт webhook, принимает ответы`"]

  subgraph system["01-bot"]
    direction TB
    app["`**Bot App**
[Container: Node.js + Hono]
Проверяет подлинность запросов,
выполняет юзкейсы UC-1…UC-6,
ходит во внешние API.
GET /health, POST /telegram/webhook`"]

    env[("`**Окружение**
[Container: переменные окружения]
TELEGRAM_TOKEN, WEATHER_API_KEY,
WEBHOOK_SECRET, PUBLIC_URL, HOST, PORT`")]

    scripts["`**Скрипты управления**
[Container: Node.js, только локально]
tunnel.mjs, webhook.mjs:
туннель, ручная регистрация webhook`"]
  end

  weather["`**WeatherAPI.com**`"]
  fx["`**Frankfurter**`"]
  joke["`**JokeAPI**`"]
  dog["`**Dog CEO**
dog.ceo/api + images.dog.ceo`"]

  telegram -- "`POST /telegram/webhook
[HTTPS + secret token]`" --> app
  app -- "`process.env при старте`" --> env
  app -- "`setWebhook при старте (PUBLIC_URL),
sendMessage, sendPhoto, getMe
[HTTPS, bot token]`" --> telegram
  app -- "`UC-2: current.json
[HTTPS/JSON]`" --> weather
  app -- "`UC-3, UC-4: latest, currencies
[HTTPS/JSON]`" --> fx
  app -- "`UC-5: /joke/Категория?safe-mode
[HTTPS/JSON]`" --> joke
  app -- "`UC-6: /breeds/image/random
[HTTPS/JSON]`" --> dog
  telegram -- "`UC-6: скачивает фото
[HTTPS]`" --> dog
  scripts -- "process.env" --> env
  scripts -- "`setWebhook, getWebhookInfo
[HTTPS]`" --> telegram

  classDef container fill:#438dd5,stroke:#3c7fc0,color:#ffffff
  classDef external fill:#8a8a8a,stroke:#6b6b6b,color:#ffffff
  classDef externalNew fill:#8a8a8a,stroke:#2e7d32,stroke-width:4px,color:#ffffff
  class app,env,scripts container
  class telegram,weather,fx external
  class joke,dog externalNew
  style system fill:#ffffff,stroke:#444444,stroke-width:1px,stroke-dasharray:6 4,color:#444444
```

🖼 Картинка: [svg/2-containers.svg](svg/2-containers.svg)

| Контейнер | Технология | Ответственность |
|---|---|---|
| **Bot App** | Node.js ≥ 22.9, Hono + `@hono/node-server` | Webhook-сервер, `/health` и вся логика бота (уровень 3) |
| Окружение | переменные окружения: локально — `.env` + `.env.local`, на Render — Environment сервиса | Секреты и настройки. Код только читает `process.env`; без обязательных переменных Bot App не стартует |
| Скрипты управления | `npm run tunnel`, `npm run webhook:*` | Локально: туннель и регистрация webhook. На Render не нужны — Bot App регистрирует webhook сам по `PUBLIC_URL` |

Назад: [Уровень 1](1-context.md) · Дальше: [Уровень 3 — Компоненты по юзкейсам](3-1-components-start.md)
