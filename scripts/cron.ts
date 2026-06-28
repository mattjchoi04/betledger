/**
 * Background data refresh daemon.
 *
 * Run alongside `npm run dev`:
 *   npx tsx scripts/cron.ts
 *
 * Or add to package.json:
 *   "cron": "tsx scripts/cron.ts"
 *   then: npm run dev & npm run cron
 *
 * This script calls the Next.js API routes to warm the server-side cache.
 * The Next.js dev server must be running at DEV_URL before starting this.
 */

import cron from "node-cron";
import axios from "axios";

const DEV_URL = process.env.DEV_URL ?? "http://localhost:3000";

async function call(path: string, label: string) {
  try {
    const start = Date.now();
    await axios.get(`${DEV_URL}${path}`, { timeout: 30_000 });
    console.log(`[cron] ${label} — ${Date.now() - start}ms`);
  } catch (err) {
    const msg = axios.isAxiosError(err) ? err.message : String(err);
    console.error(`[cron] ${label} FAILED: ${msg}`);
  }
}

async function refreshAll() {
  const today = new Date().toISOString().slice(0, 10);
  await Promise.allSettled([
    call(`/api/gamedata?date=${today}`, "fixtures"),
    call("/api/data-status",            "status check"),
  ]);
}

// Refresh today's fixtures every 5 minutes
cron.schedule("*/5 * * * *", () => {
  console.log(`[cron] ${new Date().toLocaleTimeString()} — refreshing fixtures`);
  void refreshAll();
});

// Refresh Kalshi market prices every 60 seconds during match hours (8am–1am UTC)
cron.schedule("* 8-23,0 * * *", async () => {
  await call("/api/data-status", "kalshi/odds freshness ping");
});

console.log("[cron] scheduler started — waiting for jobs…");
console.log(`[cron] target: ${DEV_URL}`);
void refreshAll(); // immediate warm-up
