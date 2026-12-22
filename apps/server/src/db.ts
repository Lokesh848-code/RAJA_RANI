import { PrismaClient } from "@prisma/client";

declare global {
  // eslint-disable-next-line no-var
  var prisma: PrismaClient | undefined;
}

/**
 * A free online database (Neon) goes to sleep after five quiet minutes and closes its connections.
 * So connections idle for four minutes are replaced, and a waking database gets time to answer.
 */
function databaseUrl() {
  const value = process.env.DATABASE_URL;
  if (!value || !URL.canParse(value)) return value;
  const url = new URL(value);
  for (const [name, seconds] of [["max_idle_connection_lifetime", "240"], ["connect_timeout", "15"]]) {
    if (!url.searchParams.has(name)) url.searchParams.set(name, seconds);
  }
  return url.toString();
}

export const prisma =
  global.prisma ||
  new PrismaClient({
    datasourceUrl: databaseUrl(),
    transactionOptions: { maxWait: 10_000, timeout: 15_000 },
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  global.prisma = prisma;
}
