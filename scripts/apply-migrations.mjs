// Brings the online database up to date before the server starts.
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const env = { ...process.env };
// Neon offers its pooled address by default, but migrations need the direct one
if (env.DATABASE_URL) env.DATABASE_URL = env.DATABASE_URL.replace(/-pooler(\.[^/]*neon\.tech)/, "$1");

const prisma = createRequire(import.meta.url).resolve("prisma/build/index.js");
const args = [prisma, "migrate", "deploy", `--schema=${path.join(root, "prisma/schema.prisma")}`];

// A sleeping database can miss the first attempt
for (let attempt = 1; ; attempt++) {
  try {
    execFileSync(process.execPath, args, { cwd: root, env, stdio: "inherit" });
    break;
  } catch {
    if (attempt === 3) {
      console.error("[database] Could not update the database. Check DATABASE_URL.");
      process.exit(1);
    }
    await sleep(3000);
  }
}
