import { sql } from "drizzle-orm";
import { json } from "@/server/api";
import { getDb } from "@/server/db";

export const dynamic = "force-dynamic";

/** Says which version runs and whether it reaches its database. The release waits for this answer. */
export async function GET() {
  const version = process.env.APP_VERSION || "development";
  try {
    await (await getDb()).execute(sql`SELECT 1`);
    return json({ version, database: true });
  } catch {
    return json({ version, database: false }, 503);
  }
}
