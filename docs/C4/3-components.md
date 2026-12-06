# C4 · Уровень 3 — Компоненты Bot App

Внутреннее устройство контейнера Bot App. Три слоя, зависимости направлены строго вниз:
**Presentation → Business → Data**. Слои собираются в `src/index.mjs` (composition root).

```mermaid
---
title: "01-bot · C4 уровень 3 · Компоненты Bot App"
---
flowchart TB
  agent["`**Агент туннеля**
[Container: ssh -R]`"]

  subgraph app["Bot App · Node.js + Hono"]
    direction TB

    subgraph presentation["Presentation · src/presentation"]
      direction TB
      honoApp["`**http/app.mjs**
[Hono]
POST /telegram/webhook:
secret token → JSON → bodyLimit →
200 OK → handleUpdate`"]
      security["`**http/security.mjs**
[функции]
isValidSecret (timingSafeEqual),
дедупликация update_id`"]
      controller["`**telegram/commandController**
[Controller]
parseCommand, таблица «команда → юзкейс»,
UC-1 /start (showHelp), обработка ошибок`"]
      presenter["`**telegram/presenter**
[Presenter]
Weather, Conversion → HTML-текст,
экранирование`"]
    end

    subgraph business["Business · src/business · юзкейсы"]
      direction LR
      weatherUC["`**weather.mjs**
UC-2 getCurrentWeather · /weather
город не пустой, ≤ 100 символов`"]
      currencyUC["`**currency.mjs**
UC-3 convertCurrency · /convert 100 USD EUR
UC-4 listCurrencies · /convert
сумма > 0, валюты из справочника (кеш 12 ч)`"]
    end

    subgraph data["Data · src/data"]
      direction LR
      weatherClient["`**weatherApiClient**
DTO → модель Weather`"]
      fxClient["`**frankfurterClient**
Курсы и список валют`"]
      tgClient["`**telegramClient**
sendMessage, getMe,
setWebhook`"]
    end
  end

  weather["`**WeatherAPI.com**`"]
  fx["`**Frankfurter**`"]
  telegram["`**Telegram Bot API**`"]

  agent -- "HTTP, loopback" --> honoApp
  honoApp -- "проверка секрета, дедуп" --> security
  honoApp -- "handleUpdate(update)" --> controller
  controller -- "/weather → getCurrentWeather()" --> weatherUC
  controller -- "/convert → convertCurrency() · listCurrencies()" --> currencyUC
  controller -- "результат юзкейса" --> presenter
  controller -- "sendMessage" --> tgClient
  weatherUC -- "getCurrent" --> weatherClient
  currencyUC -- "getLatestRates, getCurrencies" --> fxClient
  weatherClient -- "HTTPS" --> weather
  fxClient -- "HTTPS" --> fx
  tgClient -- "HTTPS" --> telegram

  classDef component fill:#85bbf0,stroke:#5d82a8,color:#000000
  classDef container fill:#438dd5,stroke:#3c7fc0,color:#ffffff
  classDef external fill:#8a8a8a,stroke:#6b6b6b,color:#ffffff
  class honoApp,security,controller,presenter,weatherUC,currencyUC,weatherClient,fxClient,tgClient component
  class agent container
  class weather,fx,telegram external
  style app fill:#ffffff,stroke:#444444,stroke-dasharray:6 4,color:#444444
  style presentation fill:#f3f8fd,stroke:#5d82a8,color:#2b4a6b
  style business fill:#f3f8fd,stroke:#5d82a8,color:#2b4a6b
  style data fill:#f3f8fd,stroke:#5d82a8,color:#2b4a6b
```

🖼 Картинка: [svg/3-components.svg](svg/3-components.svg)

| Слой | Компоненты | Что делает | Чего не делает |
|---|---|---|---|
| Presentation | `http/app`, `http/security`, `telegram/commandController` (+ `parseCommand`), `telegram/presenter` | HTTP (Hono), проверка secret token; controller выбирает юзкейс, presenter оформляет ответ; UC-1 `/start` целиком здесь | Не ходит во внешние API, не проверяет бизнес-правила |
| Business | `weather.mjs` (UC-2), `currency.mjs` (UC-3, UC-4) | Один юзкейс = одна функция = одна задача пользователя со своими правилами | Не знает про Telegram, Hono и формат ответов API |
| Data | `weatherApiClient`, `frankfurterClient`, `telegramClient` (+ общий `httpClient`) | Вызовы внешних API, перевод DTO в модели и ошибки | Не содержит бизнес-логики |

### Юзкейсы бизнес-слоя

Юзкейс — обычная функция бизнес-слоя: одна задача пользователя, одна команда.
Связь «команда → юзкейс» собрана в таблице `commands` в
[commandController.mjs](../../src/presentation/telegram/commandController.mjs), юзкейсы создаются в [index.mjs](../../src/index.mjs).

| Юзкейс | Команда | Функция · файл | Правила | Данные |
|---|---|---|---|---|
| **UC-1** Показать справку | `/start`, `/help` | — (только `commandController` → `presenter.formatStart`) | — | — |
| **UC-2** Узнать погоду | `/weather <город>` | `getCurrentWeather` · [weather.mjs](../../src/business/weather.mjs) | город не пустой, ≤ 100 символов | `weatherApiClient` → WeatherAPI.com |
| **UC-3** Конвертировать сумму | `/convert <сумма> <из> [в]` | `convertCurrency` · [currency.mjs](../../src/business/currency.mjs) | сумма > 0 и ≤ 10¹², коды из справочника; без «в» — 5 популярных валют | `frankfurterClient` → Frankfurter |
| **UC-4** Список валют | `/convert` без аргументов | `listCurrencies` · [currency.mjs](../../src/business/currency.mjs) | — | `frankfurterClient` → Frankfurter |

Сквозные модули `src/shared`: `errors` (ошибки с безопасным `userMessage`) и `logger` (маскирует секреты).
Ими пользуются все слои, поэтому на схеме они не показаны.

Назад: [Уровень 2](2-containers.md) · Дальше: [Динамика — /weather](4-dynamic-weather.md)
