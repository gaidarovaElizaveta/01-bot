/**
 * Минимальный логгер с маскированием секретов.
 * Любая строка, совпадающая с зарегистрированным секретом, заменяется на ***.
 */
const secrets = new Set();

export function registerSecret(value) {
  if (typeof value === 'string' && value.length >= 8) secrets.add(value);
}

function redact(value) {
  let text = value instanceof Error ? `${value.name}: ${value.message}` : String(value);
  if (value instanceof Error && value.cause) text += ` (cause: ${redact(value.cause)})`;
  for (const secret of secrets) text = text.split(secret).join('***');
  return text;
}

function write(level, args) {
  const line = `${new Date().toISOString()} ${level.padEnd(5)} ${args.map(redact).join(' ')}`;
  (level === 'ERROR' || level === 'WARN' ? console.error : console.log)(line);
}

export const logger = {
  info: (...args) => write('INFO', args),
  warn: (...args) => write('WARN', args),
  error: (...args) => write('ERROR', args),
};
