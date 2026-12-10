import fs from "fs";
import path from "path";
import { exportDbBackup, pullFromSupabase } from "../server/db/store.ts";
import { isSupabaseConfigured } from "../src/lib/supabase-service.ts";

async function main() {
  if (isSupabaseConfigured()) {
    console.log("[Backup] Pulling latest state from Supabase...");
    await pullFromSupabase(true);
  } else {
    console.log("[Backup] Supabase not configured — snapshotting current seeded store.");
  }
  const backup = exportDbBackup();
  const dir = path.join(process.cwd(), "backups");
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outPath = path.join(dir, `traceedu-backup-${stamp}.json`);
  fs.writeFileSync(outPath, JSON.stringify(backup, null, 2), "utf8");
  console.log(`[Backup] Saved ${outPath} (${JSON.stringify(backup.counts)})`);
}

main().catch((err) => {
  console.error("[Backup] Failed:", err);
  process.exit(1);
});
