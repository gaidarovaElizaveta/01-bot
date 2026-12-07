# C4 · Динамическая диаграмма — UC-2 «Узнать погоду» (`/weather Минск`)

Как один запрос проходит через контейнеры и компоненты.

```mermaid
sequenceDiagram
    autonumber
    actor U as Пользователь
    participant TG as Telegram Bot API
    participant E as Вход<br/>(Render edge или туннель)
    participant A as Hono app<br/>(http/app.mjs)
    participant H as commandController<br/>+ parseCommand
    participant UC as getCurrentWeather<br/>(UC-2, application)
    participant WC as weatherApiClient<br/>(adapters)
    participant W as WeatherAPI.com
    participant P as weatherPresenter

    U->>TG: /weather Минск
    TG->>E: HTTPS POST /telegram/webhook<br/>X-Telegram-Bot-Api-Secret-Token
    E->>A: HTTP
    A->>A: secret token ✓ (timingSafeEqual)<br/>JSON ✓, тело ≤ 256 КБ, update_id новый
    A-->>TG: 200 OK (сразу, без ожидания API)
    A->>H: handleUpdate(update)
    H->>H: разбор: команда weather, город «Минск»
    H->>UC: getCurrentWeather({ city: "Минск" })
    UC->>UC: город не пустой, ≤ 100 символов
    UC->>WC: getCurrent("Минск")
    WC->>W: GET current.json?q=Минск&lang=ru
    W-->>WC: JSON
    WC-->>UC: Weather (модель)
    UC->>P: weather(w) — временное исключение
    P-->>UC: HTML-текст
    UC-->>H: Reply { text }
    H->>TG: sendMessage (HTTPS, bot token)
    TG-->>U: 📍 Минск … °C
```

🖼 Картинка: [svg/5-dynamic-weather.svg](svg/5-dynamic-weather.svg)

Чужой запрос (без верного secret token) останавливается на шаге 4 с ответом `401`, и его тело даже не читается.

Назад: [Deployment — production](4-2-deployment-production.md) · [Оглавление](../README.md)
