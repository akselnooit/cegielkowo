import fs from "node:fs";
import path from "node:path";
import { drizzle as drizzlePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { migrate as migratePg } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { seedWorld } from "@/server/db/seed";
import * as schema from "@/server/db/schema";

export type Db = NodePgDatabase<typeof schema>;
/** The database, or a transaction on it. */
export type Executor = Pick<Db, "select" | "insert" | "update" | "delete" | "execute">;

interface Handle {
  db: Db;
  close: () => Promise<void>;
}

declare global {
  // The development server loads this module again after every change; the database stays open.
  var __cegielkowoDb: Promise<Handle> | undefined;
}

const MIGRATION_LOCK = 72_340_117;

async function open(): Promise<Handle> {
  const migrationsFolder = path.resolve(process.cwd(), "drizzle");
  const url = (process.env.DATABASE_URL || "").trim();
  if (!url && process.env.NODE_ENV === "production") throw new Error("DATABASE_URL is required in production.");

  if (url) {
    const pool = new Pool({ connectionString: url, max: 10, connectionTimeoutMillis: 10_000 });
    const db = drizzlePg(pool, { schema });
    // During an update the old and the new server may start at the same time; only one of them migrates.
    const client = await pool.connect();
    try {
      await client.query("SELECT pg_advisory_lock($1)", [MIGRATION_LOCK]);
      await migratePg(db, { migrationsFolder });
      await seedWorld(db);
      await client.query("SELECT pg_advisory_unlock($1)", [MIGRATION_LOCK]);
    } finally {
      client.release();
    }
    return { db, close: () => pool.end() };
  }

  // Without a database server: PostgreSQL inside the process, on disk while developing, in memory in tests.
  // Loaded only here, because the released container does not even contain it.
  const [{ PGlite }, { drizzle: drizzlePglite }, { migrate: migratePglite }] = await Promise.all([
    import("@electric-sql/pglite"),
    import("drizzle-orm/pglite"),
    import("drizzle-orm/pglite/migrator"),
  ]);
  const folder = path.resolve(process.cwd(), "data", "pglite");
  if (!process.env.VITEST) fs.mkdirSync(folder, { recursive: true });
  const client = process.env.VITEST ? new PGlite() : new PGlite(folder);
  const db = drizzlePglite(client, { schema }) as unknown as Db;
  await migratePglite(db as unknown as Parameters<typeof migratePglite>[0], { migrationsFolder });
  await seedWorld(db);
  return { db, close: () => client.close() };
}

export async function getDb(): Promise<Db> {
  globalThis.__cegielkowoDb ??= open().catch((error) => {
    globalThis.__cegielkowoDb = undefined;
    throw error;
  });
  return (await globalThis.__cegielkowoDb).db;
}

export async function closeDb(): Promise<void> {
  const handle = globalThis.__cegielkowoDb;
  globalThis.__cegielkowoDb = undefined;
  if (handle) await (await handle).close();
}

export { schema };
