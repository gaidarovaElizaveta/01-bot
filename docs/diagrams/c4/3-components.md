# C4 · Уровень 3 — Компоненты Bot App

Внутреннее устройство контейнера Bot App. Три слоя, зависимости направлены строго вниз:
**Presentation → Business → Data**. Слои собираются в `src/index.mjs` (composition root).

Зелёной рамкой отмечено новое по ТЗ [03-joke](../../specs/03-joke.md) и [04-dog](../../specs/04-dog.md): добавлено вместе с командами `/joke` и `/dog`.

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
UC-1 /start (showHelp), обработка ошибок,
ответ текстом или фото`"]
      presenter["`**telegram/presenter**
[Presenter]
Weather, Conversion, Joke → HTML-текст,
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
      jokeUC["`**joke.mjs**
UC-5 getJoke · /joke programming
категория — латиница или Any`"]
      dogUC["`**dog.mjs**
UC-6 getRandomDogPhoto · /dog
отдаёт только ссылки images.dog.ceo`"]
    end

    subgraph data["Data · src/data"]
      direction LR
      weatherClient["`**weatherApiClient**
DTO → модель Weather`"]
      fxClient["`**frankfurterClient**
Курсы и список валют`"]
      jokeClient["`**jokeApiClient**
DTO → модель Joke,
400/106 → NotFound`"]
      dogClient["`**dogCeoClient**
DTO → URL картинки`"]
      tgClient["`**telegramClient**
sendMessage, sendPhoto,
getMe, setWebhook`"]
    end
  end

  weather["`**WeatherAPI.com**`"]
  fx["`**Frankfurter**`"]
  joke["`**JokeAPI**`"]
  dog["`**Dog CEO**`"]
  telegram["`**Telegram Bot API**`"]

  agent -- "HTTP, loopback" --> honoApp
  honoApp -- "проверка секрета, дедуп" --> security
  honoApp -- "handleUpdate(update)" --> controller
  controller -- "/weather → getCurrentWeather()" --> weatherUC
  controller -- "/convert → convertCurrency() · listCurrencies()" --> currencyUC
  controller -- "/joke → getJoke()" --> jokeUC
  controller -- "/dog → getRandomDogPhoto()" --> dogUC
  controller -- "результат юзкейса" --> presenter
  controller -- "sendMessage, sendPhoto" --> tgClient
  weatherUC -- "getCurrent" --> weatherClient
  currencyUC -- "getLatestRates, getCurrencies" --> fxClient
  weatherClient -- "HTTPS" --> weather
  jokeUC -- "getRandom" --> jokeClient
  dogUC -- "getRandomImage" --> dogClient
  fxClient -- "HTTPS" --> fx
  jokeClient -- "HTTPS" --> joke
  dogClient -- "HTTPS" --> dog
  tgClient -- "HTTPS" --> telegram

  classDef component fill:#85bbf0,stroke:#5d82a8,color:#000000
  classDef container fill:#438dd5,stroke:#3c7fc0,color:#ffffff
  classDef external fill:#8a8a8a,stroke:#6b6b6b,color:#ffffff
  class honoApp,security,controller,presenter,weatherUC,currencyUC,weatherClient,fxClient,tgClient component
  class agent container
  class weather,fx,telegram external
  classDef componentNew fill:#85bbf0,stroke:#2e7d32,stroke-width:4px,color:#000000
  classDef externalNew fill:#8a8a8a,stroke:#2e7d32,stroke-width:4px,color:#ffffff
  class jokeUC,dogUC,jokeClient,dogClient componentNew
  class joke,dog externalNew
  style app fill:#ffffff,stroke:#444444,stroke-dasharray:6 4,color:#444444
  style presentation fill:#f3f8fd,stroke:#5d82a8,color:#2b4a6b
  style business fill:#f3f8fd,stroke:#5d82a8,color:#2b4a6b
  style data fill:#f3f8fd,stroke:#5d82a8,color:#2b4a6b
```

🖼 Картинка: [svg/3-components.svg](svg/3-components.svg)

| Слой | Компоненты | Что делает | Чего не делает |
|---|---|---|---|
| Presentation | `http/app`, `http/security`, `telegram/commandController` (+ `parseCommand`), `telegram/presenter` | HTTP (Hono), проверка secret token; controller выбирает юзкейс, presenter оформляет ответ; UC-1 `/start` целиком здесь | Не ходит во внешние API, не проверяет бизнес-правила |
| Business | `weather.mjs` (UC-2), `currency.mjs` (UC-3, UC-4), **`joke.mjs` (UC-5), `dog.mjs` (UC-6)** | Один юзкейс = одна функция = одна задача пользователя со своими правилами | Не знает про Telegram, Hono и формат ответов API |
| Data | `weatherApiClient`, `frankfurterClient`, **`jokeApiClient`, `dogCeoClient`**, `telegramClient` (+ общий `httpClient`) | Вызовы внешних API, перевод DTO в модели и ошибки | Не содержит бизнес-логики |

### Юзкейсы бизнес-слоя

Юзкейс — обычная функция бизнес-слоя: одна задача пользователя, одна команда.
Связь «команда → юзкейс» собрана в таблице `commands` в
[commandController.mjs](../../../src/presentation/telegram/commandController.mjs), юзкейсы создаются в [index.mjs](../../../src/index.mjs).

| Юзкейс | Команда | Функция · файл | Правила | Данные |
|---|---|---|---|---|
| **UC-1** Показать справку | `/start`, `/help` | — (только `commandController` → `presenter.formatStart`) | — | — |
| **UC-2** Узнать погоду | `/weather <город>` | `getCurrentWeather` · [weather.mjs](../../../src/business/weather.mjs) | город не пустой, ≤ 100 символов | `weatherApiClient` → WeatherAPI.com |
| **UC-3** Конвертировать сумму | `/convert <сумма> <из> [в]` | `convertCurrency` · [currency.mjs](../../../src/business/currency.mjs) | сумма > 0 и ≤ 10¹², коды из справочника; без «в» — 5 популярных валют | `frankfurterClient` → Frankfurter |
| **UC-4** Список валют | `/convert` без аргументов | `listCurrencies` · [currency.mjs](../../../src/business/currency.mjs) | — | `frankfurterClient` → Frankfurter |
| **UC-5** Получить шутку | `/joke [категория]` | `getJoke` · [joke.mjs](../../../src/business/joke.mjs) | ≤ 1 аргумента; категория из латинских букв, пусто → `Any`; всегда `safe-mode` | `jokeApiClient` → JokeAPI |
| **UC-6** Получить фото собаки | `/dog` | `getRandomDogPhoto` · [dog.mjs](../../../src/business/dog.mjs) | аргументы игнорируются; отдаём только `https://images.dog.ceo/…` | `dogCeoClient` → Dog CEO; фото отправляет `telegramClient.sendPhoto` |

Сквозные модули `src/shared`: `errors` (ошибки с безопасным `userMessage`) и `logger` (маскирует секреты).
Ими пользуются все слои, поэтому на схеме они не показаны.

Назад: [Уровень 2](2-containers.md) · Дальше: [Динамика — /weather](4-dynamic-weather.md)
