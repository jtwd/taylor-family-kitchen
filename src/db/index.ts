import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { loadEnv } from "@/lib/load-env";
import { schema } from "@/db/schema";

loadEnv();

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error("DATABASE_URL is not set. Copy .env.example to .env and point it at Postgres.");
}

const transactionPool =
  url.includes(":6543") || url.includes("pgbouncer=true");

const globalForDb = globalThis as unknown as { pg?: ReturnType<typeof postgres> };

export const pg =
  globalForDb.pg ??
  postgres(url, {
    max: process.env.VERCEL ? 1 : 8,
    prepare: !transactionPool,
    idle_timeout: 20,
    connect_timeout: 15,
  });

if (process.env.NODE_ENV !== "production") globalForDb.pg = pg;

export const db = drizzle(pg, { schema });
