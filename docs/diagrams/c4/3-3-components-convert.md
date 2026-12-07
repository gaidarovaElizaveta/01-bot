# C4 · Уровень 3 — Компоненты: UC-3 «Конвертировать сумму» (`/convert <сумма> <из> [в]`)

Какие компоненты Bot App участвуют в одном юзкейсе. Сплошные стрелки — правило зависимостей
(presentation → application → adapters), пунктир — временное исключение application → presenter (см. [AGENTS.md](../../../AGENTS.md)).

```mermaid
---
title: "01-bot · C4 уровень 3 · UC-3 convertCurrency"
---
flowchart TB
  telegram["`**Telegram Bot API**`"]

  subgraph app["Bot App"]
    direction TB
    subgraph presentation["Presentation · src/presentation"]
      direction LR
      http["`**http/app.mjs**
secret token → JSON → 200 OK`"]
      controller["`**telegram/commandController**
и parseCommand
convert → parseConvertArgs(args)
→ convertCurrency({ amount, from, to })`"]
      presenter["`**presenters/convertPresenter**
conversion(c), error(err)`"]
    end
    subgraph application["Application · src/application"]
      usecase["`**convertCurrency.mjs**
UC-3 · сумма > 0 и ≤ 10¹², коды из справочника
и currencyCatalog (кеш 12 ч)`"]
    end
    subgraph adapters["Adapters · src/adapters"]
      direction LR
      adapter["`**frankfurterClient**
latest, currencies`"]
      tgClient["`**telegramClient**
sendMessage, sendPhoto`"]
    end
  end
  ext["`**Frankfurter**`"]

  telegram -- "POST /telegram/webhook" --> http
  http -- "handleUpdate(update)" --> controller
  controller -- "вызов юзкейса" --> usecase
  usecase -. "`временное исключение:
текст ответа`" .-> presenter
  usecase -- "данные" --> adapter
  adapter -- "`GET latest, currencies
[HTTPS/JSON]`" --> ext
  usecase -- "Reply { text }" --> controller
  controller -- "sendMessage" --> tgClient
  tgClient -- "HTTPS, bot token" --> telegram

  classDef component fill:#85bbf0,stroke:#5d82a8,color:#000000
  classDef componentNew fill:#85bbf0,stroke:#2e7d32,stroke-width:4px,color:#000000
  classDef external fill:#8a8a8a,stroke:#6b6b6b,color:#ffffff
  classDef externalNew fill:#8a8a8a,stroke:#2e7d32,stroke-width:4px,color:#ffffff
  class http,controller,tgClient component
  class presenter,usecase,adapter component
  class telegram external
  class ext external
  style app fill:#ffffff,stroke:#444444,stroke-dasharray:6 4,color:#444444
  style presentation fill:#f3f8fd,stroke:#5d82a8,color:#2b4a6b
  style application fill:#f3f8fd,stroke:#5d82a8,color:#2b4a6b
  style adapters fill:#f3f8fd,stroke:#5d82a8,color:#2b4a6b
```

🖼 Картинка: [svg/3-3-components-convert.svg](svg/3-3-components-convert.svg)

| Что | Как |
|---|---|
| Разбор в presentation | число из «10,5», пропуск to / в / in |
| Ошибки | AMOUNT_INVALID, AMOUNT_TOO_LARGE, CURRENCY_CODE_INVALID, CURRENCY_NOT_SUPPORTED, RATES_UNAVAILABLE |

Назад: [UC-2](3-2-components-weather.md) · Дальше: [UC-4](3-4-components-currencies.md)
