# Архитектура 01-bot (C4)

Telegram-бот с тремя командами: `/start`, `/weather <город>`, `/convert <сумма> <валюта> [валюта]`.
Приложение работает локально (localhost), наружу публикуется через туннель.
Поддерживаются два провайдера (переменная `TUNNEL`): **Cloudflare Tunnel** (схемы ниже) и **localhost.run** —
SSH-туннель, используемый по умолчанию, потому что в текущей сети соединение cloudflared с Cloudflare
(порт 7844) обрывается на TLS-рукопожатии. Отличия — в разделе «Безопасность».

---

## Уровень 1. Контекст (System Context)

```mermaid
flowchart LR
    user(["👤 Пользователь<br/>Telegram-клиент"])
    tg["Telegram Bot API<br/><i>внешняя система</i>"]
    bot["<b>01-bot</b><br/>наша система"]
    weather["WeatherAPI.com<br/><i>погода, ключ API</i>"]
    fx["Frankfurter<br/><i>курсы ЕЦБ, без ключа</i>"]

    user -- "команды /weather, /convert" --> tg
    tg -- "webhook (HTTPS + secret token)" --> bot
    bot -- "sendMessage (HTTPS + bot token)" --> tg
    bot -- "GET current.json (HTTPS + key)" --> weather
    bot -- "GET latest (HTTPS)" --> fx
```

| Участник | Роль |
|---|---|
| Пользователь | Пишет боту команды в Telegram |
| Telegram Bot API | Доставляет сообщения боту (webhook) и принимает ответы (`sendMessage`) |
| 01-bot | Наша система: разбирает команды, получает данные, отвечает |
| WeatherAPI.com | Текущая погода по городу |
| Frankfurter | Курсы валют ЕЦБ (обновляются раз в рабочий день; RUB нет) |

---

## Уровень 2. Контейнеры (Containers)

```mermaid
flowchart LR
    tg["Telegram Bot API"]

    subgraph cf["Cloudflare"]
        edge["Cloudflare Edge<br/><i>*.trycloudflare.com<br/>TLS-терминация, валидный сертификат</i>"]
    end

    subgraph mac["Локальная машина (localhost)"]
        cfd["cloudflared<br/><i>агент туннеля</i>"]
        app["Bot App<br/><i>Node.js + Hono<br/>127.0.0.1:3000</i>"]
        secret[(".webhook-secret<br/>token.mjs")]
    end

    weather["WeatherAPI.com"]
    fx["Frankfurter"]

    tg -- "① HTTPS POST /telegram/webhook<br/>X-Telegram-Bot-Api-Secret-Token" --> edge
    edge == "② зашифрованный туннель<br/>(QUIC/HTTP2 + TLS),<br/>исходящее соединение от cloudflared" ==> cfd
    cfd -- "③ HTTP по loopback<br/>+ CF-Connecting-IP" --> app
    app -. читает .-> secret
    app -- "HTTPS" --> tg
    app -- "HTTPS" --> weather
    app -- "HTTPS" --> fx
```

| Контейнер | Технология | Ответственность |
|---|---|---|
| Cloudflare Edge | Cloudflare | Публичный HTTPS-адрес, TLS с валидным сертификатом (Telegram требует HTTPS) |
| cloudflared | `cloudflared tunnel --url` | Держит **исходящее** шифрованное соединение к Cloudflare; на машине не открывается ни одного входящего порта |
| Bot App | Node.js ≥ 20, Hono + @hono/node-server | Проверка подлинности запроса, обработка команд, вызовы внешних API |
| Секреты | `token.mjs`, `.webhook-secret` (в `.gitignore`, права 600) | Bot token, ключ WeatherAPI, общий секрет webhook |

---

## Уровень 3. Компоненты Bot App (трёхслойная архитектура)

```mermaid
flowchart TB
    subgraph P["Presentation — src/presentation"]
        server["http/server.mjs<br/><i>адаптер Node (@hono/node-server),<br/>таймауты, IP соединения</i>"]
        app["http/app.mjs<br/><i>Hono: secureHeaders, /health,<br/>монтирование роутов</i>"]
        route["http/routes/telegramWebhook.mjs<br/><i>Hono-роут: JSON, bodyLimit,<br/>Update, 200 OK, дедуп</i>"]
        auth["http/middleware/telegramAuth.mjs<br/><i>Hono-middleware</i>"]
        sec["http/security.mjs<br/><i>чистые функции: secret token,<br/>IP Telegram, дедуп</i>"]
        handler["telegram/updateHandler.mjs<br/><i>роутинг команд, ответы</i>"]
        parse["telegram/parseCommand.mjs"]
        fmt["telegram/formatters.mjs<br/><i>HTML + экранирование</i>"]
    end

    subgraph B["Business — src/business"]
        ws["weatherService<br/><i>валидация города</i>"]
        cs["currencyService<br/><i>валидация суммы/валют,<br/>кеш списка валют, расчёт</i>"]
        models["models.mjs<br/><i>Weather, Conversion</i>"]
    end

    subgraph D["Data — src/data"]
        wc["weatherApiClient<br/><i>DTO → Weather</i>"]
        fc["frankfurterClient"]
        tc["telegramClient"]
        http["httpClient<br/><i>fetch + таймаут</i>"]
    end

    shared["shared/<br/>errors, logger (маскирует секреты)"]

    server --> app
    app --> route
    route --> auth
    auth --> sec
    route --> handler
    handler --> parse
    handler --> fmt
    handler --> ws
    handler --> cs
    handler --> tc
    ws --> wc
    cs --> fc
    wc --> http
    fc --> http
    tc --> http
```

**Hono — оболочка слоя представления.** Он инкапсулирует HTTP: маршруты, цепочку middleware,
лимит тела, заголовки безопасности. Логика проверки подлинности — чистые функции в `security.mjs`,
без зависимости от фреймворка. `app.mjs` не знает про Node: IP TCP-соединения приходит через
`getPeerIp`, который подставляет адаптер `server.mjs`. Поэтому приложение целиком тестируется
через `app.request()` без запуска сервера, а при переезде на другой рантайм (Bun, Workers)
меняется только `server.mjs`. Business и Data о Hono не знают.

**Правило зависимостей:** Presentation → Business → Data. Нижний слой ничего не знает о верхнем:
сервисы не знают про Telegram, клиенты не знают про команды. Слои собираются в одном месте —
`src/index.mjs` (composition root), зависимости передаются через параметры фабрик,
поэтому любой слой легко подменить в тестах.

| Слой | Что делает | Чего не делает |
|---|---|---|
| Presentation | HTTP (Hono), проверка подлинности, разбор команд, форматирование ответа | Не ходит во внешние API, не валидирует бизнес-правила |
| Business | Правила: «сумма > 0», «валюта поддерживается», «город не пустой» | Не знает про Telegram и формат ответов API |
| Data | Вызовы WeatherAPI / Frankfurter / Telegram, перевод DTO в доменные модели и ошибки | Не содержит бизнес-логики |

Ошибки: Data выбрасывает `NotFoundError` / `ExternalServiceError`, Business — `ValidationError`.
У всех есть `userMessage` — безопасный текст для пользователя; технические детали идут только в лог.

---

## Последовательность: `/weather Москва`

```mermaid
sequenceDiagram
    autonumber
    actor U as Пользователь
    participant TG as Telegram
    participant CF as Cloudflare + cloudflared
    participant S as Hono app<br/>(telegramAuth, bodyLimit)
    participant H as updateHandler
    participant WS as weatherService
    participant WC as weatherApiClient

    U->>TG: /weather Москва
    TG->>CF: HTTPS POST /telegram/webhook<br/>X-Telegram-Bot-Api-Secret-Token
    CF->>S: по туннелю, CF-Connecting-IP
    S->>S: секрет ✓, IP Telegram ✓, тело ≤ 256 КБ, JSON ✓
    S-->>TG: 200 OK (сразу)
    S->>H: update (если update_id новый)
    H->>WS: getCurrentWeather("Москва")
    WS->>WC: getCurrent("Москва")
    WC-->>WS: Weather
    WS-->>H: Weather
    H->>TG: sendMessage (HTTPS, bot token)
    TG-->>U: 📍 Москва … −5 °C
```

---

## Безопасность канала Telegram ↔ приложение

Цель — быть уверенными, что запрос на webhook отправил именно Telegram, и что его никто не прочитал и не подменил по пути.

### «Договор» между Telegram и приложением

1. При первом запуске генерируется **общий секрет** — 256 бит из `crypto.randomBytes`, файл `.webhook-secret` (права `600`, в `.gitignore`).
2. Скрипт `npm run tunnel` (или `webhook:set`) вызывает `setWebhook` **по HTTPS с bot token** и передаёт Telegram этот секрет в `secret_token`.
   Канал регистрации защищён: bot token знают только Telegram и мы, значит, никто другой не может перезаписать webhook.
3. Дальше Telegram прикладывает секрет к **каждому** запросу в заголовке `X-Telegram-Bot-Api-Secret-Token`.
   Его знают только две стороны — Telegram и наше приложение. Cloudflare видит заголовок (он терминирует TLS), но сам выдать себя за Telegram не может без bot token: перерегистрировать webhook ему нечем.

### Уровни защиты

| # | Механизм | От чего защищает |
|---|---|---|
| 1 | **TLS** Telegram → Cloudflare Edge (валидный сертификат) | Прослушивание и подмена в интернете |
| 2 | **Шифрованный туннель** Edge → cloudflared (TLS поверх QUIC/HTTP2, исходящее соединение) | Перехват между Cloudflare и машиной; нет открытых входящих портов |
| 3 | Сервер слушает **только `127.0.0.1`** | Доступ к приложению в обход туннеля |
| 4 | **Secret token**, сравнение за постоянное время (`timingSafeEqual`) | Поддельные запросы от тех, кто узнал URL туннеля; атаки по времени |
| 5 | **IP-фильтр** `149.154.160.0/20`, `91.108.4.0/22` по `CF-Connecting-IP` (доверяем только при соединении с loopback). **Только для Cloudflare**, см. ниже | Запросы не из сетей Telegram, даже при утечке секрета |
| 6 | Проверки до чтения тела, лимит тела 256 КБ, таймауты заголовков/запроса | Перегрузка и «медленные» атаки |
| 7 | **Дедупликация `update_id`** | Повторная обработка (ретраи Telegram, replay перехваченного запроса) |
| 8 | `allowed_updates: ["message"]`, `drop_pending_updates` | Лишние типы событий и «хвост» старых апдейтов |
| 9 | Экранирование HTML во всех ответах | Инъекции разметки через ввод пользователя / ответы API |
| 10 | Логгер маскирует токены, URL с ключами не попадают в ошибки | Утечка секретов в логах |
| 11 | `npm run tunnel` снимает webhook при остановке | Telegram не стучится на брошенный адрес |

### localhost.run: что меняется

```mermaid
flowchart LR
    tg["Telegram Bot API"] -- "HTTPS + secret token" --> lr["localhost.run<br/><i>*.lhr.life, TLS-терминация</i>"]
    lr == "SSH-туннель (шифрованный),<br/>исходящее соединение от ssh" ==> ssh["ssh -R<br/>(локально)"]
    ssh -- "HTTP по loopback" --> app["Bot App<br/>127.0.0.1:3000"]
```

- Шифрование на всём пути сохраняется: HTTPS до localhost.run, дальше SSH-туннель, затем loopback.
- **Проверки IP нет.** localhost.run пропускает заголовки клиента как есть и не добавляет реальный IP
  (проверено: присланные `X-Forwarded-For` / `CF-Connecting-IP` / `X-Real-IP` дошли до сервера без изменений).
  Проверять по ним — значит доверять подделке, поэтому при `TUNNEL=localhost.run` проверка выключается
  в `config.mjs`, а сервер пишет об этом предупреждение при старте.
- Подлинность запроса держится на **secret token** (256 бит, знают только Telegram и мы) + дедупликации `update_id`.
- Адрес `*.lhr.life` периодически меняется — `npm run tunnel` замечает новый адрес и перерегистрирует webhook.
- Как и Cloudflare, localhost.run терминирует TLS и технически видит содержимое запросов (включая заголовок с секретом).
  Bot token через туннель не проходит: исходящие вызовы Telegram API идут напрямую.

### Почему не mTLS / подпись тела

Telegram не умеет предъявлять клиентский сертификат и не подписывает тело запроса (HMAC) — единственный механизм аутентификации webhook,
который он поддерживает, это `secret_token`. Поэтому «печать» = секрет + проверка сети отправителя + шифрование на всём пути.
Загрузка собственного сертификата в `setWebhook` (`certificate`) нужна только при прямом хостинге с self-signed сертификатом; у нас TLS терминирует Cloudflare с доверенным сертификатом.

### Что улучшить при переходе с Quick Tunnel на постоянный

- **Named Tunnel** на своём домене (`cloudflared tunnel create`) — стабильный адрес, не нужно перерегистрировать webhook.
- **Cloudflare WAF-правило** на этом hostname: пропускать только `ip.src in {149.154.160.0/20 91.108.4.0/22}` и путь `/telegram/webhook` — чужие запросы отсекаются ещё на edge.
- Ротация `.webhook-secret`: удалить файл → перезапустить сервер → `npm run webhook:set`.
