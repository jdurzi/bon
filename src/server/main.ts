import { app } from './app';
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

await app.listen({ host: config.host, port: config.port });
