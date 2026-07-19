import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as typeof globalThis & {
  __specproofPrisma?: PrismaClient;
};

/**
 * Reuse a single client during local hot reload. Production runtimes receive one
 * client per process and should use a connection pooler in DATABASE_URL.
 */
export const prisma =
  globalForPrisma.__specproofPrisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.__specproofPrisma = prisma;
}

export * from '@prisma/client';
