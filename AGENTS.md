# AGENTS.md — правила проекта 01-bot

Telegram-бот на Node.js (ESM, `.mjs`) + Hono. Команды: `/start`, `/weather`, `/convert`, `/joke`, `/dog`.
Этот файл — правила для людей и агентов, которые меняют код. Если правило мешает, сначала поменяйте его здесь
(с причиной), потом код.

## Команды

```bash
npm test              # все тесты, включая проверку зависимостей слоёв (test/architecture.test.mjs)
npm start             # локальный запуск: .env + .env.local, слушает 127.0.0.1:3000
npm run tunnel        # туннель localhost.run и регистрация webhook (только локально)
npm run docs:diagrams # перерисовать SVG из Mermaid в docs/diagrams/
```

## Слои

| Слой | Папка | Что делает | Чего не делает |
|---|---|---|---|
| **Presentation** | `src/presentation/` | HTTP (Hono): webhook, `/health`, проверка secret token. Telegram: разбор команды (`parseCommand.mjs`), роутинг «команда → юзкейс» (`commandController.mjs`), отправка ответа (`sendMessage` / `sendPhoto`). **Presenter'ы** (`telegram/presenters/`) — все тексты ответов | Не ходит во внешние API, не проверяет бизнес-правила |
| **Application** | `src/application/` | Юзкейсы: один файл = один юзкейс = одна задача пользователя. Бизнес-правила и валидация, вызов адаптеров, вызов presenter'а своей команды | Не знает про Telegram API, Hono, формат ответов внешних API; сам текст не пишет |
| **Adapters** | `src/adapters/` | Клиенты внешних API (WeatherAPI, Frankfurter, JokeAPI, Dog CEO, Telegram) и общий `httpClient`. DTO → модель, ошибки → `AppError` с кодом | Нет бизнес-логики и текстов для пользователя |
| **Shared** | `src/shared/` | `errors.mjs` (`AppError` + `ErrorCode`), `logger.mjs` (маскирует секреты) | Не импортирует слои |
| Composition root | `src/index.mjs`, `src/config.mjs` | Сборка слоёв, конфигурация из окружения, запуск сервера | — |

Юзкейсы:

| UC | Команда | Файл | Presenter |
|---|---|---|---|
| UC-1 showHelp | `/start`, `/help` | `application/showHelp.mjs` | `startPresenter` |
| UC-2 getCurrentWeather | `/weather <город>` | `application/getCurrentWeather.mjs` | `weatherPresenter` |
| UC-3 convertCurrency | `/convert <сумма> <из> [в]` | `application/convertCurrency.mjs` | `convertPresenter` |
| UC-4 listCurrencies | `/convert` | `application/listCurrencies.mjs` | `convertPresenter` |
| UC-5 getJoke | `/joke [категория]` | `application/getJoke.mjs` | `jokePresenter` |
| UC-6 getRandomDogPhoto | `/dog` | `application/getRandomDogPhoto.mjs` | `dogPresenter` |

Ответы вне команд (ответ по умолчанию, непредвиденная ошибка) — `defaultPresenter`, его вызывает контроллер.

## Правило зависимостей

```
presentation  →  application  →  adapters
      ↘              ↘              ↘
                   shared
```

- Зависимости направлены только вниз. `adapters` не импортирует `application` и `presentation`;
  `application` не импортирует ничего из `presentation`, кроме исключения ниже.
- Слои связываются в `src/index.mjs`: зависимости передаются параметрами фабрик (`create…({ client, logger })`).
  Presentation получает юзкейсы и клиент Telegram параметрами, а не импортом.
- **Временное исключение: `application → presentation/telegram/presenters/*`.** Юзкейс вызывает presenter своей
  команды и возвращает готовый ответ `Reply` (`{ text }` или `{ photo }`, см. `application/reply.mjs`).
  Импортировать из presentation что-то кроме presenter'ов нельзя. Как исключение убрать — в «Planned evolution».
- Правило проверяет тест `test/architecture.test.mjs`; нарушение = упавший `npm test`.

## Presenter'ы

- **Именование:** файл `src/presentation/telegram/presenters/<команда>Presenter.mjs`, экспорт — объект
  `<команда>Presenter` (`weatherPresenter`, `jokePresenter`). Один presenter на команду; у `/convert` один presenter
  на два юзкейса. Методы называются по тому, что они показывают: `weather(w)`, `conversion(c)`, `joke(j)`,
  `greeting(name)`; ошибки — `error(err)`; особые ответы — глаголом/существительным по смыслу (`badRequest()`, `sendFailed()`).
- **Только возвращают строки** (HTML для `parse_mode: HTML`). Никаких вызовов API, логов, исключений.
- **Весь текст ответа — в presenter'е.** Юзкейсы и адаптеры текстов не пишут: они кидают `AppError` с `code`
  и `data`, presenter по коду собирает сообщение (`error(err)`).
- Всё, что пришло извне (ввод пользователя, ответы API), проходит через `escapeHtml` из `telegram/html.mjs`.
- Обращение к пользователю — на «ты». Значки: ⚠️ — ошибка/сервис недоступен, ❌ — «не нашёл», 🤔 — «не понял запрос».

## Юзкейсы и адаптеры

- Юзкейс — фабрика `create<ИмяЮзкейса>(deps)`, возвращает функцию `(input) => Promise<Reply>`.
- Ожидаемые ошибки (`AppError`) юзкейс превращает в текст через `presentErrors(run, presenter, logger)`;
  сбои внешних сервисов (`ExternalServiceError`) при этом пишутся в лог. Непредвиденные ошибки летят в контроллер,
  он отвечает `defaultPresenter.unexpectedError()`.
- **Разбор команды — только в presentation** (`parseCommand.mjs`): разбиение на слова, число из строки (`10,5`),
  служебные слова `to / в / in`, «у `/joke` не больше одного слова». Юзкейс получает уже разобранные значения
  и проверяет бизнес-правила (сумма > 0, город ≤ 100 символов, категория из латиницы).
- Адаптер кидает `ExternalServiceError(<SERVICE>_UNAVAILABLE)` на любой сбой (таймаут, сеть, не 2xx, не JSON,
  неожиданный формат) и `NotFoundError` там, где сервис явно сказал «не найдено». URL в текст ошибки не попадает.
- Новые коды ошибок — только в `ErrorCode` (`shared/errors.mjs`).

## Конфигурация и секреты

- Код читает только `process.env` (`src/config.mjs`). Файлы с секретами код не открывает.
- Источники, по убыванию приоритета: окружение shell / Render → `.env.local` → `.env`.
  `.env` — секреты, `.env.local` — настройки этой машины; оба в `.gitignore`. Шаблон — `.env.example`.
- Обязательные: `TELEGRAM_TOKEN`, `WEATHER_API_KEY`, `WEBHOOK_SECRET` (32–256 символов `A-Z a-z 0-9 _ -`).
  Без них или с неверным форматом приложение **падает на старте** (код 1, одна строка без значений).
- `PUBLIC_URL` (https) — бот сам регистрирует webhook при старте; локально он пустой в `.env.local`,
  там webhook регистрирует туннель.
- Секреты не коммитятся никогда; на Render они в Environment (`sync: false` в `render.yaml`).

## Деплой

- Render по `render.yaml`: `npm ci`, `npm start`, health check `/health`, `HOST=0.0.0.0`.
- `buildFilter`: пересборка только при изменении `src/**`, `package.json`, `package-lock.json`, `render.yaml`.
  Правки в `docs/`, `README.md`, `AGENTS.md`, `test/` не деплоятся.
- `GET /health` → `200 {"status":"ok"}`: без секретов и без обращений к внешним сервисам.
- Пока бот работает на Render, не запускайте `npm run tunnel` — туннель перехватит webhook, а при выходе снимет его.

## Решения дизайн-ревью (/joke, /dog)

Что не описано в ТЗ `docs/specs/03-joke.md` и `04-dog.md` и как решили:

| № | Вопрос | Решение |
|---|---|---|
| D-1 | На каком слое отправляется фото | В presentation: юзкейс возвращает `{ photo: url }`, контроллер вызывает `sendPhoto`. Бизнес-слой не знает про Telegram |
| D-2 | Как отправлять фото | `sendPhoto` по URL: Telegram сам скачивает картинку, бот байты не гоняет |
| D-3 | Ошибка `sendPhoto` | Ловит контроллер, отвечает `dogPresenter.sendFailed()` (ТЗ 04-dog, AC-6). Если упал и запасной `sendMessage` — только лог |
| D-4 | Какие ссылки Dog CEO принимать | Только `https://images.dog.ceo/…`; иначе — «сервис недоступен». Чужая ссылка в чат не попадёт |
| D-5 | «Не найдено» у JokeAPI | HTTP 400 + `code: 106` (и для неизвестной категории, и для категории без safe-шуток, например `Dark`) → `JOKE_NOT_FOUND`; остальное → `JOKE_UNAVAILABLE` |
| D-6 | Категория в URL | Только `[A-Za-z]{1,20}`, `encodeURIComponent`; иначе «не нашёл» без запроса к API. Список категорий не храним — регистр и допустимость проверяет JokeAPI |
| D-7 | Где проверять «лишние слова» у `/joke` | В разборе команды (presentation), ответ — `jokePresenter.badRequest()` |
| D-8 | Ответ по умолчанию в группах | ТЗ требует отвечать на любое сообщение; в **группах бот молчит** (иначе отвечал бы на команды других ботов), в личке — список команд из ТЗ |
| D-9 | Тон | Все сообщения на «ты» (как в ТЗ), включая старые команды |
| D-10 | Приветствие | Дословно из ТЗ (FR-3) |
| D-11 | Таймауты и повторы | Таймаут внешних вызовов 8 с, повторов нет; Telegram получает `200 OK` сразу |
| D-12 | Проверка отказов | Адреса `JOKE_API_URL`, `DOG_API_URL` настраиваются — для AC «неверный адрес в настройках» |

## Как добавить команду

1. ТЗ — в `docs/specs/`; выписать неясности, решения — в таблицу выше.
2. Диаграммы: юзкейс и сценарии успеха/отказа в `docs/use-cases/`, C4 (контекст, контейнеры,
   компоненты по сценарию, deployment) в `docs/diagrams/`. Перерисовать SVG: `npm run docs:diagrams`.
3. Код снизу вверх: адаптер → `ErrorCode` → юзкейс → presenter → строка в `routes` контроллера и в `BOT_COMMANDS`.
4. Тесты: `npm test` (включая архитектурный).
5. Строки ручной проверки — в таблицу в `README.md`, пройти их в продакшене.

## Planned evolution

- **Убрать исключение application → presentation.** Юзкейс возвращает результат (модель или ошибку-код),
  presenter вызывает контроллер. Тогда `application` перестанет зависеть от Telegram-текстов, а `presentErrors`
  переедет в presentation.
- Типизировать `Reply` (JSDoc → TypeScript или проверка в рантайме).
- Повтор запроса к внешним API при сетевой ошибке (1 повтор с задержкой) — если сбои станут заметны.
- Кеш справочника валют — общий для инстансов (сейчас в памяти процесса).
- Диаграммы: при необходимости перейти с Mermaid на PlantUML (`.puml`) — сейчас Mermaid в `.md`, diff смотрим по `.md`.
