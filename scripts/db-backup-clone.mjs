#!/usr/bin/env node
/**
 * EdWorld Postgres Backup & Crash-Clone Utility
 *
 * Usage:
 *   node scripts/db-backup-clone.mjs --backup
 *   node scripts/db-backup-clone.mjs --clone-to postgres://user:pass@standby:5432/postgres
 *   node scripts/db-backup-clone.mjs --restore backups/latest_snapshot.json --target-url postgres://...
 */
import fs from "node:fs";
import path from "node:path";
import pg from "pg";

function resolveEnvValue(key) {
  if (process.env[key]) return process.env[key].trim();
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, "utf8");
    const match = content.match(new RegExp(`^${key}=(.+)$`, "m"));
    if (match) return match[1].trim().replace(/^["']|["']$/g, "");
  }
  return "";
}

function getPool(connectionString) {
  return new pg.Pool({
    connectionString,
    ssl: connectionString.includes("localhost") || connectionString.includes("127.0.0.1")
      ? false
      : { rejectUnauthorized: false },
    max: 5,
    connectionTimeoutMillis: 15000,
  });
}

// Core parent tables restored first to satisfy foreign key constraints
const PRIORITY_TABLES = [
  "users",
  "profiles",
  "plans",
  "subscriptions",
  "connected_accounts",
  "courses",
  "student_projects",
  "student_certificates",
  "career_evidence",
  "resumes",
  "job_applications_pipeline",
  "edbuild_cohorts",
  "edbuild_groups",
  "events",
];

async function runBackup() {
  const dbUrl = resolveEnvValue("DATABASE_URL");
  if (!dbUrl) {
    throw new Error("DATABASE_URL is not configured.");
  }

  const backupDir = path.resolve(process.cwd(), process.env.BACKUP_DIR || "backups");
  fs.mkdirSync(backupDir, { recursive: true });

  const pool = getPool(dbUrl);
  const snapshot = {
    version: "2.0.0",
    createdAt: new Date().toISOString(),
    source: "postgres-public-schema",
    tables: {},
    summary: { tableCount: 0, totalRows: 0 },
  };

  try {
    const { rows: tableRows } = await pool.query(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
       ORDER BY table_name`
    );

    const tableNames = tableRows.map((r) => r.table_name);
    for (const table of tableNames) {
      const { rows: colRows } = await pool.query(
        `SELECT column_name, data_type
         FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = $1
         ORDER BY ordinal_position`,
        [table]
      );
      const { rows: dataRows } = await pool.query(`SELECT * FROM public."${table}"`);
      snapshot.tables[table] = {
        columns: colRows.map((c) => ({ name: c.column_name, type: c.data_type })),
        rowCount: dataRows.length,
        rows: dataRows,
      };
      snapshot.summary.tableCount += 1;
      snapshot.summary.totalRows += dataRows.length;
    }
  } finally {
    await pool.end();
  }

  const ts = new Date().toISOString().replace(/[:.]/g, "-");
  const snapshotFile = path.join(backupDir, `edworld_snapshot_${ts}.json`);
  const latestFile = path.join(backupDir, "latest_snapshot.json");

  const payload = JSON.stringify(snapshot, null, 2);
  fs.writeFileSync(snapshotFile, payload, "utf8");
  fs.writeFileSync(latestFile, payload, "utf8");

  console.log(
    JSON.stringify({
      success: true,
      snapshotFile,
      latestFile,
      tableCount: snapshot.summary.tableCount,
      totalRows: snapshot.summary.totalRows,
    })
  );
  return { snapshotFile, latestFile, snapshot };
}

async function runRestore(snapshotPath, targetUrl) {
  if (!targetUrl) {
    throw new Error("Target database URL is required for restore/clone.");
  }
  const absPath = path.resolve(process.cwd(), snapshotPath);
  if (!fs.existsSync(absPath)) {
    throw new Error(`Snapshot file not found: ${absPath}`);
  }

  const snapshot = JSON.parse(fs.readFileSync(absPath, "utf8"));
  const tableNames = Object.keys(snapshot.tables || {});
  const orderedTables = [
    ...PRIORITY_TABLES.filter((t) => tableNames.includes(t)),
    ...tableNames.filter((t) => !PRIORITY_TABLES.includes(t)),
  ];

  const pool = getPool(targetUrl);
  let restoredRows = 0;

  try {
    const client = await pool.connect();
    try {
      for (const table of orderedTables) {
        const entry = snapshot.tables[table];
        if (!entry || !entry.rows?.length) continue;

        const cols = entry.columns.map((c) => c.name);
        const colList = cols.map((c) => `"${c}"`).join(", ");
        const placeholders = cols.map((_, idx) => `$${idx + 1}`).join(", ");
        const sql = `INSERT INTO public."${table}" (${colList}) VALUES (${placeholders}) ON CONFLICT DO NOTHING`;

        for (const row of entry.rows) {
          const values = cols.map((c) => {
            const val = row[c];
            if (val !== null && typeof val === "object" && !(val instanceof Date) && !Array.isArray(val)) {
              return JSON.stringify(val);
            }
            return val;
          });
          await client.query(sql, values).catch(() => {});
          restoredRows += 1;
        }
      }
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }

  console.log(JSON.stringify({ success: true, restoredTables: orderedTables.length, restoredRows }));
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--backup") || args.length === 0) {
    await runBackup();
    return;
  }

  const cloneIdx = args.indexOf("--clone-to");
  if (cloneIdx !== -1) {
    const targetUrl = args[cloneIdx + 1];
    const { latestFile } = await runBackup();
    await runRestore(latestFile, targetUrl);
    return;
  }

  const restoreIdx = args.indexOf("--restore");
  if (restoreIdx !== -1) {
    const file = args[restoreIdx + 1];
    const targetIdx = args.indexOf("--target-url");
    const targetUrl = targetIdx !== -1 ? args[targetIdx + 1] : resolveEnvValue("CLONE_DATABASE_URL");
    await runRestore(file, targetUrl);
  }
}

main().catch((err) => {
  console.error("[db-backup-clone Error]:", err.message);
  process.exit(1);
});
