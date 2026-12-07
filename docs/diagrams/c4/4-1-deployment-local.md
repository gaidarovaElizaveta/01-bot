# C4 · Deployment — локальный запуск

Бот запущен на ноутбуке разработчика, Telegram достучивается до него через SSH-туннель localhost.run.
Нужен для разработки и ручной проверки; пока работает production, туннель не запускаем (AGENTS.md → «Деплой»).

```mermaid
---
title: "01-bot · Deployment · локально"
---
flowchart TB
  telegram["`**Telegram Bot API**
[Software System, внешняя]`"]

  subgraph lr["localhost.run · облако"]
    edge["`**Сервер туннеля**
xxx.lhr.life, TLS
с доверенным сертификатом`"]
  end

  subgraph mac["Ноутбук разработчика · macOS"]
    direction TB
    subgraph node1["Процесс Node.js ≥ 22.9 · npm start"]
      app["`**Bot App**
[Container]
слушает 127.0.0.1:3000`"]
    end
    subgraph node2["Процесс Node.js · npm run tunnel"]
      tunnel["`**scripts/tunnel.mjs**
запускает ssh -R,
ловит адрес, setWebhook`"]
      ssh["`**ssh -R 80:127.0.0.1:3000**
исходящее соединение`"]
    end
    files[("`**.env + .env.local**
секреты и настройки,
в .gitignore, права 600`")]
  end

  apis["`**WeatherAPI · Frankfurter
JokeAPI · Dog CEO**
[внешние]`"]

  telegram -- "`HTTPS + secret token`" --> edge
  edge == "`SSH-туннель`" ==> ssh
  ssh -- "`HTTP по loopback`" --> app
  tunnel -- "запускает" --> ssh
  tunnel -- "`setWebhook(xxx.lhr.life)
[HTTPS, bot token]`" --> telegram
  app -- "`sendMessage, sendPhoto`" --> telegram
  app -- "HTTPS" --> apis
  node1 -. "`--env-file-if-exists`" .-> files
  node2 -. "`--env-file-if-exists`" .-> files

  classDef container fill:#438dd5,stroke:#3c7fc0,color:#ffffff
  classDef external fill:#8a8a8a,stroke:#6b6b6b,color:#ffffff
  class app,tunnel,ssh,files container
  class telegram,edge,apis external
  style mac fill:#ffffff,stroke:#444444,stroke-dasharray:6 4,color:#444444
  style lr fill:#ffffff,stroke:#444444,stroke-dasharray:6 4,color:#444444
  style node1 fill:#f3f8fd,stroke:#5d82a8,color:#2b4a6b
  style node2 fill:#f3f8fd,stroke:#5d82a8,color:#2b4a6b
```

🖼 Картинка: [svg/4-1-deployment-local.svg](svg/4-1-deployment-local.svg)

| Узел | Что запущено | Конфигурация |
|---|---|---|
| Ноутбук | `npm start` — Bot App на `127.0.0.1:3000`; `npm run tunnel` — ssh-туннель | `.env` (секреты) + `.env.local` (`HOST=127.0.0.1`, `PUBLIC_URL=` пустой) |
| localhost.run | публичный `https://xxx.lhr.life`, адрес периодически меняется | — |
| Webhook | регистрирует `tunnel.mjs` при каждом новом адресе; Ctrl+C снимает webhook | — |

Назад: [Компоненты UC-6](3-6-components-dog.md) · Дальше: [Deployment — production](4-2-deployment-production.md)
