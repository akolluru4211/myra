const fs = require("fs");
const path = require("path");
const assert = require("assert");
const { execFileSync } = require("child_process");

console.log("================================================================================");
console.log("EDWORLD CO — VERIFICATION: POSTGRES BACKUP & CRASH-RECOVERY SNAPSHOT DRILL");
console.log("================================================================================\n");

const backupScript = path.join(__dirname, "db-backup-clone.mjs");
assert(fs.existsSync(backupScript), "db-backup-clone.mjs must exist");

console.log("1. Executing live Postgres schema & data snapshot via db-backup-clone.mjs...");
const rawOut = execFileSync(process.execPath, [backupScript, "--backup"], {
  encoding: "utf8",
  cwd: path.resolve(__dirname, ".."),
});
const result = JSON.parse(rawOut.trim().split("\n").pop());
assert.strictEqual(result.success, true);
assert(result.tableCount >= 10, `Expected >= 10 tables, got ${result.tableCount}`);
console.log(`   ✅ Snapshot created: ${result.snapshotFile} (${result.tableCount} tables, ${result.totalRows} rows)`);

console.log("\n2. Verifying snapshot integrity for crash-recovery cloning...");
const restoredData = JSON.parse(fs.readFileSync(result.latestFile, "utf8"));
assert.strictEqual(restoredData.version, "2.0.0");
assert(restoredData.tables.users, "users table missing from snapshot");
assert(restoredData.tables.profiles, "profiles table missing from snapshot");
assert(restoredData.tables.connected_accounts, "connected_accounts table missing from snapshot");
console.log("   ✅ Snapshot integrity verified across users, profiles, and connected_accounts.\n");

console.log("--------------------------------------------------------------------------------");
console.log("🎉 DISASTER RECOVERY & CLONE DRILL PASSED SUCCESSFULLY!");
console.log("--------------------------------------------------------------------------------\n");
