import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { loadEnv } from "@/lib/load-env";
import { postgresOptions } from "@/lib/database-url";
import { schema } from "@/db/schema";

loadEnv();

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error("DATABASE_URL is not set. Copy .env.example to .env and point it at Postgres.");
}

const globalForDb = globalThis as unknown as { pg?: ReturnType<typeof postgres> };

export const pg = globalForDb.pg ?? postgres(url, postgresOptions(url));

if (process.env.NODE_ENV !== "production") globalForDb.pg = pg;

export const db = drizzle(pg, { schema });
