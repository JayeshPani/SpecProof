import { prisma } from '@specproof/database';

import { createApiHandler } from './app.js';
import { resolveApiRuntimeConfig } from './config.js';
import { createApiServer, registerGracefulShutdown, startApiServer } from './server.js';

async function main() {
  const config = Object.freeze(resolveApiRuntimeConfig(process.env));
  const handler = createApiHandler({
    config,
    probeDatabase: async () => {
      await prisma.$queryRaw`SELECT 1`;
    },
  });
  const server = createApiServer(handler);
  registerGracefulShutdown({
    processEvents: process,
    server,
    cleanup: () => prisma.$disconnect(),
    exit: (code) => process.exit(code),
  });
  await startApiServer(server, config);
}

void main().catch(() => {
  console.error('SpecProof API failed to start.');
  process.exitCode = 1;
});
