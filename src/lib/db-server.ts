import { Pool } from "pg";
import { readFileSync } from "node:fs";
import { join } from "node:path";

declare global {
  // eslint-disable-next-line no-var
  var __pgPool: Pool | undefined;
}

function getConnectionString(): string {
  const connStr = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!connStr) {
    throw new Error(
      "[Database Configuration Error]: Neither DATABASE_URL nor POSTGRES_URL environment variable is set."
    );
  }
  return connStr;
}

export function getDbPool(): Pool {
  if (!global.__pgPool) {
    const url = new URL(getConnectionString());
    const supabaseHost = /(?:\.pooler\.supabase\.com|\.supabase\.co)$/i.test(url.hostname);
    // pg gives URL SSL parameters precedence over explicit TLS settings.
    if (supabaseHost) {
      for (const key of ["sslmode", "sslcert", "sslkey", "sslrootcert"]) url.searchParams.delete(key);
    }
    global.__pgPool = new Pool({
      connectionString: url.toString(),
      ssl: supabaseHost ? {
        ca: readFileSync(join(process.cwd(), "certs", "supabase-prod-ca-2021.crt"), "utf8"),
        rejectUnauthorized: true,
      } : { rejectUnauthorized: false },
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    });
  }
  return global.__pgPool;
}

export async function queryDb<T = any>(text: string, params?: any[]): Promise<{ rows: T[]; rowCount: number | null }> {
  const pool = getDbPool();
  const res = await pool.query(text, params);
  return { rows: res.rows, rowCount: res.rowCount };
}
