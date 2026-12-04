import { PrismaPg } from "@prisma/adapter-pg";

import { env } from "@/env.mjs";
import { PrismaClient } from "@/generated/prisma/client";
import { getDbSsl } from "@/server/dbSsl";

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };

export const prisma =
  globalForPrisma.prisma ||
  new PrismaClient({
    adapter: new PrismaPg({
      connectionString: env.DATABASE_URL,
      ssl: getDbSsl(env.DATABASE_URL), // TLS unless local; see dbSsl.ts
      connectionTimeoutMillis: 5000, // Prisma 6 default; pg waits forever otherwise
    }),
    //TODO Re-enable debug
    /* log:
      env.NODE_ENV === "development" ? ["query", "error", "warn"] : ["error"],
      */
  });

if (env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
