/**
 * Общие типы ошибок. Используются всеми слоями.
 *
 * AppError несёт `userMessage` — безопасный текст, который можно показать
 * пользователю в Telegram. Технические детали остаются в `message` / `cause`
 * и попадают только в логи.
 */
export class AppError extends Error {
  /**
   * @param {string} userMessage  текст для пользователя
   * @param {object} [options]
   * @param {unknown} [options.cause]
   * @param {string} [options.details]  подробности для лога
   * @param {string} [options.icon]     значок перед текстом в Telegram (по умолчанию ⚠️)
   */
  constructor(userMessage, { cause, details, icon = '⚠️' } = {}) {
    super(details ?? userMessage, { cause });
    this.name = new.target.name;
    this.userMessage = userMessage;
    this.icon = icon;
  }
}

/** Пользователь ввёл некорректные данные. */
export class ValidationError extends AppError {}

/** Запрошенная сущность не найдена (город, валюта, шутки в категории). */
export class NotFoundError extends AppError {}

/** Внешний сервис недоступен или ответил ошибкой. */
export class ExternalServiceError extends AppError {}
