/**
 * Адаптер Node.js для Hono-приложения: единственное место, где HTTP-слой
 * знает, что работает именно под Node.
 */
import { serve } from '@hono/node-server';
import { getConnInfo } from '@hono/node-server/conninfo';

/** IP TCP-соединения (для локального туннеля — 127.0.0.1). */
export const getNodePeerIp = (c) => getConnInfo(c).remote.address;

export function startServer({ app, host, port, onListening }) {
  const server = serve({ fetch: app.fetch, hostname: host, port }, onListening);

  // Защита от «медленных» клиентов.
  server.headersTimeout = 5_000;
  server.requestTimeout = 10_000;
  server.keepAliveTimeout = 5_000;

  return server;
}
