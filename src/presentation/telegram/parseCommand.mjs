/**
 * Разбирает текст сообщения как команду бота.
 *   "/weather Нижний Новгород"   → { command: 'weather', argsText: 'Нижний Новгород', args: [...] }
 *   "/convert@MyBot 100 usd eur" → { command: 'convert', mention: 'MyBot', args: ['100','usd','eur'] }
 * Возвращает null, если текст — не команда.
 */
const COMMAND_RE = /^\/([a-z0-9_]{1,32})(?:@([a-z0-9_]{3,64}))?(?:\s+([\s\S]*))?$/i;

export function parseCommand(text) {
  const match = COMMAND_RE.exec((text ?? '').trim());
  if (!match) return null;
  const [, command, mention = null, rest = ''] = match;
  const argsText = rest.trim();
  return {
    command: command.toLowerCase(),
    mention,
    argsText,
    args: argsText ? argsText.split(/\s+/) : [],
  };
}
