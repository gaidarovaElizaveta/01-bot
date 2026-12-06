/**
 * Общий HTTP-клиент слоя данных: таймаут, разбор JSON, единый тип ошибки.
 * URL намеренно НЕ попадает в текст ошибки — в нём бывают ключи и токены.
 */
export class HttpError extends Error {
  constructor(message, { status = null, data = null, cause } = {}) {
    super(message, { cause });
    this.name = 'HttpError';
    this.status = status;
    this.data = data;
  }
}

export async function requestJson(url, { method = 'GET', body, timeoutMs = 8_000 } = {}) {
  let response;
  try {
    response = await fetch(url, {
      method,
      headers: body ? { 'content-type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    const reason = err.name === 'TimeoutError' ? 'timeout' : 'network error';
    throw new HttpError(`${method} ${new URL(url).host}: ${reason}`, { cause: err });
  }

  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // не JSON — оставляем data = null
  }

  if (!response.ok) {
    throw new HttpError(`${method} ${new URL(url).host}: HTTP ${response.status}`, {
      status: response.status,
      data,
    });
  }
  return data;
}
