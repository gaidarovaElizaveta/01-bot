/**
 * Общие типы ошибок. Используются всеми слоями.
 *
 * AppError несёт `userMessage` — безопасный текст, который можно показать
 * пользователю в Telegram. Технические детали остаются в `message` / `cause`
 * и попадают только в логи.
 */
export class AppError extends Error {
  constructor(userMessage, { cause, details } = {}) {
    super(details ?? userMessage, { cause });
    this.name = new.target.name;
    this.userMessage = userMessage;
  }
}

/** Пользователь ввёл некорректные данные. */
export class ValidationError extends AppError {}

/** Запрошенная сущность не найдена (город, валюта). */
export class NotFoundError extends AppError {}

/** Внешний сервис недоступен или ответил ошибкой. */
export class ExternalServiceError extends AppError {}
