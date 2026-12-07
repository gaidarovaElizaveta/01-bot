# C4 · Deployment — production (Render)

Бот работает на Render как Web Service по [render.yaml](../../../render.yaml). Туннель не нужен:
HTTPS терминирует Render, webhook бот регистрирует сам при старте по `PUBLIC_URL`.

```mermaid
---
title: "01-bot · Deployment · production (Render)"
---
flowchart TB
  telegram["`**Telegram Bot API**
[Software System, внешняя]`"]

  github["`**GitHub**
gaidarovaElizaveta/01-bot`"]

  subgraph render["Render · region oregon · plan free"]
    direction TB
    lb["`**Render edge**
zero1-bot.onrender.com (HTTPS)
TLS, проверка /health`"]
    subgraph service["Web Service zero1-bot · Node 24"]
      app["`**Bot App**
[Container]
npm start · слушает 0.0.0.0:$PORT`"]
    end
    envs[("`**Environment**
TELEGRAM_TOKEN, WEATHER_API_KEY,
WEBHOOK_SECRET (sync: false)
PUBLIC_URL, HOST=0.0.0.0`")]
  end

  apis["`**WeatherAPI · Frankfurter
JokeAPI · Dog CEO**
[внешние]`"]

  github -- "`push → автодеплой
только src/**, package*.json,
render.yaml (buildFilter)`" --> service
  telegram -- "`POST /telegram/webhook
[HTTPS + secret token]`" --> lb
  lb -- "HTTP внутри Render" --> app
  app -- "process.env" --> envs
  app -- "`при старте: setWebhook(PUBLIC_URL),
setMyCommands; ответы: sendMessage, sendPhoto
[HTTPS, bot token]`" --> telegram
  app -- "HTTPS" --> apis

  classDef container fill:#438dd5,stroke:#3c7fc0,color:#ffffff
  classDef external fill:#8a8a8a,stroke:#6b6b6b,color:#ffffff
  class app,envs container
  class telegram,github,lb,apis external
  style render fill:#ffffff,stroke:#444444,stroke-dasharray:6 4,color:#444444
  style service fill:#f3f8fd,stroke:#5d82a8,color:#2b4a6b
```

🖼 Картинка: [svg/4-2-deployment-production.svg](svg/4-2-deployment-production.svg)

| Что | Как |
|---|---|
| Сборка | `npm ci`, старт `npm start`; Node 24 (`NODE_VERSION`) |
| Деплой | автоматически при push, но только если изменились `src/**`, `package.json`, `package-lock.json`, `render.yaml` |
| Секреты | в Environment сервиса, в репозитории их нет (`sync: false`) |
| Health check | `GET /health` → `200 {"status":"ok"}` |
| Webhook | при каждом старте `setWebhook(PUBLIC_URL/telegram/webhook, WEBHOOK_SECRET)` без сброса очереди |
| Сон free-инстанса | без запросов засыпает; запрос Telegram будит его (до ~1 мин), Telegram повторяет доставку |

Назад: [Deployment — локально](4-1-deployment-local.md) · Дальше: [Динамика — /weather](5-dynamic-weather.md)
