import { app, notify } from './app';
import { findPaymentReminders } from './bons';
import { config } from './config';
import { sqlite } from './db';

if (config.signIn.method === 'none')
  app.log.warn('AUTH is none: everyone who can open Bon can see and change every bill');

for (const signal of ['SIGTERM', 'SIGINT'] as const)
  process.once(signal, async () => {
    await app.close();
    sqlite.close();
    process.exit(0);
  });

setInterval(() => findPaymentReminders().forEach(notify), 60_000).unref();

await app.listen({ host: config.host, port: config.port });
