# C4 · Динамическая диаграмма — UC-2 «Узнать погоду» (`/weather Минск`)

Как один запрос проходит через контейнеры и компоненты.

```mermaid
sequenceDiagram
    autonumber
    actor U as Пользователь
    participant TG as Telegram Bot API
    participant T as Туннель<br/>(сервер + агент)
    participant A as Hono app<br/>(http/app.mjs)
    participant H as commandController
    participant P as presenter
    participant UC as getCurrentWeather<br/>(UC-2, business/weather.mjs)
    participant WC as weatherApiClient
    participant W as WeatherAPI.com

    U->>TG: /weather Минск
    TG->>T: HTTPS POST /telegram/webhook<br/>X-Telegram-Bot-Api-Secret-Token
    T->>A: по туннелю → 127.0.0.1:3000
    A->>A: secret token ✓ (timingSafeEqual)<br/>JSON ✓, тело ≤ 256 КБ, update_id новый
    A-->>TG: 200 OK (сразу, без ожидания API)
    A->>H: handleUpdate(update)
    H->>H: команда weather → юзкейс UC-2
    H->>UC: getCurrentWeather({ city: "Минск" })
    UC->>UC: город не пустой, ≤ 100 символов
    UC->>WC: getCurrent("Минск")
    WC->>W: GET current.json?q=Минск&lang=ru
    W-->>WC: JSON
    WC-->>UC: Weather (доменная модель)
    UC-->>H: Weather
    H->>P: formatWeather(weather)
    P-->>H: HTML-текст
    H->>TG: sendMessage (HTTPS, bot token)
    TG-->>U: 📍 Минск … °C
```

🖼 Картинка: [svg/4-dynamic-weather.svg](svg/4-dynamic-weather.svg)

Чужой запрос (без верного secret token) останавливается на шаге 4 с ответом `401`, и его тело даже не читается.

Назад: [Уровень 3](3-components.md) · [Оглавление](../README.md)
