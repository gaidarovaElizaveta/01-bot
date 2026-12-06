# C4 · Уровень 1 — Контекст системы

Кто пользуется ботом, какие задачи (юзкейсы) он решает и с какими внешними системами связан.
Какой компонент отвечает за каждый юзкейс — на [уровне 3](3-components.md#юзкейсы-бизнес-слоя).

```mermaid
---
title: "01-bot · C4 уровень 1 · Контекст системы"
---
flowchart TB
  user(["`**Пользователь**
[Person]
Хочет узнать погоду
и пересчитать валюту`"])

  telegram["`**Telegram**
[Software System, внешняя]
Мессенджер и Bot API:
доставляет сообщения боту
и принимает ответы`"]

  tunnel["`**Туннель**
[Software System, внешняя]
localhost.run (SSH-туннель):
публичный HTTPS-адрес
для локального бота`"]

  bot["`**01-bot**
[Software System]
UC-1 справка · /start
UC-2 погода · /weather
UC-3 конвертация · /convert
UC-4 список валют · /convert
Работает на localhost`"]

  weather["`**WeatherAPI.com**
[Software System, внешняя]
Текущая погода по городу,
доступ по ключу API`"]

  fx["`**Frankfurter**
[Software System, внешняя]
Курсы валют ЕЦБ,
без ключа`"]

  user -- "`Отправляет команды,
читает ответы
[Telegram-клиент]`" --> telegram
  telegram -- "`Доставляет обновления
[HTTPS webhook + secret token]`" --> tunnel
  tunnel -- "`Пробрасывает запросы
[шифрованный туннель]`" --> bot
  bot -- "`Отправляет ответы
[HTTPS, Bot API, bot token]`" --> telegram
  bot -- "`UC-2: запрашивает погоду
[HTTPS/JSON, ключ API]`" --> weather
  bot -- "`UC-3, UC-4: курсы и валюты
[HTTPS/JSON]`" --> fx

  classDef person fill:#08427b,stroke:#052e56,color:#ffffff
  classDef system fill:#1168bd,stroke:#0b4884,color:#ffffff
  classDef external fill:#8a8a8a,stroke:#6b6b6b,color:#ffffff
  class user person
  class bot system
  class telegram,tunnel,weather,fx external
```

🖼 Картинка: [svg/1-context.svg](svg/1-context.svg)

| Элемент | Тип | Ответственность |
|---|---|---|
| Пользователь | Person | Пишет команды в Telegram |
| **01-bot** | Наша система | Юзкейсы UC-1…UC-4 (компоненты — на [уровне 3](3-components.md#юзкейсы-бизнес-слоя)) |
| Telegram | Внешняя система | Доставляет обновления на webhook, принимает `sendMessage` |
| Туннель (localhost.run) | Внешняя система | Даёт Telegram публичный HTTPS-адрес; бот при этом слушает только `127.0.0.1` |
| WeatherAPI.com | Внешняя система | Погода по городу |
| Frankfurter | Внешняя система | Курсы ЕЦБ (обновляются раз в рабочий день, RUB нет) |

Дальше: [Уровень 2 — Контейнеры](2-containers.md)
