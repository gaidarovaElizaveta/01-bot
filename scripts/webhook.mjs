#!/usr/bin/env node
/**
 * Ручное управление webhook:
 *   npm run webhook:set -- https://xxx.trycloudflare.com
 *   npm run webhook:info
 *   npm run webhook:delete
 */
import { printWebhookInfo, registerWebhook, telegram } from './lib/webhookAdmin.mjs';

const [action, arg] = process.argv.slice(2);

try {
  switch (action) {
    case 'set': {
      if (!arg) throw new Error('Укажите публичный https-адрес туннеля: npm run webhook:set -- https://…');
      console.log(`Webhook установлен: ${await registerWebhook(arg)}`);
      break;
    }
    case 'info':
      await printWebhookInfo();
      break;
    case 'delete':
      await telegram.deleteWebhook({ drop_pending_updates: false });
      console.log('Webhook удалён');
      break;
    default:
      throw new Error('Использование: webhook.mjs set <url> | info | delete');
  }
} catch (err) {
  console.error(`Ошибка: ${err.message}`);
  process.exit(1);
}
