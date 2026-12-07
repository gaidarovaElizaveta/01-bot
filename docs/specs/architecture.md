# Спецификация: архитектура

Как устроен 01-bot: где работает, слои, правило зависимостей. Что бот умеет — в [функциональной спецификации](functional.md),
как защищён канал с Telegram — в [спецификации безопасности](security.md).

**Где работает.** Продакшен — Render (web service по [`render.yaml`](../../render.yaml)): приложение слушает
`0.0.0.0:$PORT`, HTTPS терминирует Render, webhook бот регистрирует сам при старте по `PUBLIC_URL`.
Локально — `127.0.0.1:3000`, наружу через SSH-туннель **localhost.run** (Cloudflare Tunnel пробовали первым,
но в текущей сети его соединение на порт 7844 обрывается на TLS-рукопожатии).

Правила для тех, кто меняет код (слои, presenter'ы, именование, как добавить команду) — в [AGENTS.md](../../AGENTS.md).
Этот документ объясняет, почему всё устроено так.

---

## Диаграммы

C4-диаграммы (контекст, контейнеры, компоненты по каждому юзкейсу, deployment локально и на Render, динамика `/weather`) —
в [docs/diagrams](../diagrams/README.md); юзкейсы и сценарии — в [docs/use-cases](../use-cases/1-use-cases.md).

---

## Слои и Hono

**Hono — оболочка слоя представления.** Всё HTTP — в одном файле `presentation/http/app.mjs`: эндпоинт webhook
с цепочкой «секрет → JSON → лимит тела → 200 OK», `GET /health` → `{"status":"ok"}`, заголовки безопасности.
Проверка секрета и дедупликация — функции в `http/security.mjs`. Приложение не зависит от Node: в `index.mjs` оно
запускается через `@hono/node-server`, в тестах вызывается через `app.request()` без сервера.
Application и Adapters о Hono не знают.

**Юзкейсы — фабрики-функции слоя application**, один файл на задачу пользователя: `showHelp`, `getCurrentWeather`,
`convertCurrency`, `listCurrencies`, `getJoke`, `getRandomDogPhoto`. `create<Юзкейс>(deps)` возвращает функцию
`(input) => Promise<Reply>`, где `Reply` — `{ text }` или `{ photo }`. Классов с `execute()` нет — при шести
юзкейсах это была бы лишняя церемония.

**Тексты — только в presenter'ах** (`presentation/telegram/presenters/<команда>Presenter.mjs`). Юзкейс вызывает
presenter своей команды и возвращает готовый `Reply`; это **временное исключение** из правила зависимостей
(application → presenters). Оно сделано, чтобы не держать в контроллере таблицу «юзкейс → presenter»; убрать его —
в «Planned evolution» AGENTS.md.

**Конфигурация — только из окружения.** `src/config.mjs` читает `process.env`, проверяет обязательные секреты
и отдаёт остальным неизменяемый объект `config`. Файлы с секретами код не открывает: `.env` и `.env.local` подгружает
сам Node по флагам `--env-file-if-exists` в npm-скриптах (`.env.local` важнее `.env`, окружение shell / Render
важнее обоих). Без обязательной переменной приложение падает на старте. Подробно — в [security.md](security.md#хранение-секретов).

**Правило зависимостей:** presentation → application → adapters, все могут использовать shared.
Нижний слой ничего не знает о верхнем: адаптеры не знают про команды, юзкейсы — про Telegram API и Hono.
Слои собираются в одном месте — `src/index.mjs` (composition root), зависимости передаются через параметры
фабрик, поэтому любой слой легко подменить в тестах. Правило проверяет `test/architecture.test.mjs`.

| Слой | Что делает | Чего не делает |
|---|---|---|
| Presentation | HTTP (Hono), проверка подлинности, разбор команд, роутинг на юзкейс, отправка ответа, тексты (presenter'ы) | Не ходит во внешние API, не проверяет бизнес-правила |
| Application | Юзкейсы с их правилами — «город не пустой», «сумма > 0», «валюта поддерживается», «категория из латиницы», «ссылка только на images.dog.ceo» | Не знает про Telegram API и формат ответов внешних API, сам текст не пишет |
| Adapters | Вызовы WeatherAPI / Frankfurter / JokeAPI / Dog CEO / Telegram, перевод DTO в модели и ошибки | Не содержит бизнес-логики и текстов |
| Shared | `AppError` + `ErrorCode`, логгер с маскировкой секретов, типы моделей | Не импортирует слои |

Ошибки: адаптеры выбрасывают `NotFoundError` / `ExternalServiceError`, юзкейсы — `ValidationError`; у каждой
есть `code` из `ErrorCode` и `data`. Текст по коду собирает presenter (`error(err)`), технические детали идут только в лог.

---

Связанные документы: [функциональная спецификация](functional.md) · [безопасность](security.md) · [диаграммы](../diagrams/README.md) · [AGENTS.md](../../AGENTS.md)
