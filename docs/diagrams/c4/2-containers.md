# C4 · Уровень 2 — Контейнеры

Из каких запускаемых частей состоит система и как они общаются.

Зелёной рамкой отмечено новое по ТЗ [03-joke](../../specs/03-joke.md) и [04-dog](../../specs/04-dog.md): добавлено вместе с командами `/joke` и `/dog`.

```mermaid
---
title: "01-bot · C4 уровень 2 · Контейнеры"
---
flowchart TB
  telegram["`**Telegram Bot API**
[Software System, внешняя]
Шлёт webhook, принимает ответы`"]

  edge["`**Сервер туннеля**
[Software System, внешняя]
localhost.run (xxx.lhr.life).
TLS с доверенным сертификатом`"]

  subgraph local["Локальная машина (localhost)"]
    direction TB
    agent["`**Агент туннеля**
[Container: ssh -R]
Исходящее шифрованное соединение,
входящих портов не открывает`"]

    app["`**Bot App**
[Container: Node.js 24 + Hono]
Проверяет подлинность запросов,
выполняет юзкейсы UC-1…UC-6,
ходит во внешние API.
Слушает 127.0.0.1:3000`"]

    secrets[("`**Окружение**
[Container: переменные окружения]
TELEGRAM_TOKEN, WEATHER_API_KEY,
WEBHOOK_SECRET. Локально — из .env
(в .gitignore, права 600)`")]

    scripts["`**Скрипты управления**
[Container: Node.js]
tunnel.mjs, webhook.mjs:
запуск туннеля,
регистрация webhook`"]
  end

  weather["`**WeatherAPI.com**
[Software System, внешняя]`"]
  fx["`**Frankfurter**
[Software System, внешняя]`"]
  joke["`**JokeAPI**
[Software System, внешняя]`"]
  dog["`**Dog CEO**
[Software System, внешняя]
dog.ceo/api + images.dog.ceo`"]

  telegram -- "`POST /telegram/webhook
[HTTPS + secret token]`" --> edge
  edge -- "`Пробрасывает
[SSH-туннель]`" --> agent
  agent -- "`Пробрасывает
[HTTP по loopback]`" --> app
  app -- "`process.env при старте
[--env-file-if-exists=.env]`" --> secrets
  app -- "`sendMessage, sendPhoto, getMe
[HTTPS]`" --> telegram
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
  scripts -- "Запускает" --> agent
  scripts -- "process.env" --> secrets
  scripts -- "`setWebhook с secret_token
[HTTPS]`" --> telegram

  classDef container fill:#438dd5,stroke:#3c7fc0,color:#ffffff
  classDef external fill:#8a8a8a,stroke:#6b6b6b,color:#ffffff
  class agent,app,secrets,scripts container
  class telegram,edge,weather,fx external
  classDef externalNew fill:#8a8a8a,stroke:#2e7d32,stroke-width:4px,color:#ffffff
  class joke,dog externalNew
  style local fill:#ffffff,stroke:#444444,stroke-width:1px,stroke-dasharray:6 4,color:#444444
```

🖼 Картинка: [svg/2-containers.svg](svg/2-containers.svg)

| Контейнер | Технология | Ответственность |
|---|---|---|
| Агент туннеля | `ssh -R …@localhost.run` | Исходящее шифрованное соединение; Telegram видит только публичный адрес туннеля |
| **Bot App** | Node.js ≥ 22.9, Hono + `@hono/node-server` | Webhook-сервер и вся логика бота (уровень 3) |
| Окружение | переменные окружения; локально — файл `.env`, который загружает Node | Секреты и настройки. Код их не хранит, только читает `process.env`; в логи значения попадают замаскированными |
| Скрипты управления | `npm run tunnel`, `npm run webhook:*` | Заключают «договор» с Telegram: регистрируют URL и `secret_token` |

Назад: [Уровень 1](1-context.md) · Дальше: [Уровень 3 — Компоненты](3-components.md)
