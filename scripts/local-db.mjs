// The database for playing and testing on this computer: a small PostgreSQL of the project's own,
// kept in .postgres/ and open to this computer only. The programs come with `npm install`
// (embedded-postgres); any other PostgreSQL on this computer is left alone.
//
//   node scripts/local-db.mjs          start it (does nothing if it is running)
//   node scripts/local-db.mjs migrate  start it, then bring its tables up to date
//   node scripts/local-db.mjs stop     stop it
//
// When DATABASE_URL names any other server, such as Neon, this script leaves it alone.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PORT = "5544";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const home = path.join(root, ".postgres");
const data = path.join(home, "data");

function databaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const file = path.join(root, ".env");
  const line = fs.existsSync(file) && fs.readFileSync(file, "utf8").match(/^\s*DATABASE_URL\s*=\s*["']?([^"'\r\n]+)/m);
  return line ? line[1].trim() : "";
}

function isOurs(url) {
  try {
    const { hostname, port } = new URL(url);
    return ["localhost", "127.0.0.1"].includes(hostname) && port === PORT;
  } catch {
    return false;
  }
}

/** The PostgreSQL programs for this kind of computer. */
async function programs() {
  const system = process.platform === "win32" ? "windows" : process.platform;
  try {
    return await import(`@embedded-postgres/${system}-${process.arch}`);
  } catch {
    throw new Error(
      "Its programs are missing. Run npm install, or set DATABASE_URL in .env to another PostgreSQL database (see docs/setup.md)."
    );
  }
}

function isRunning(program) {
  try {
    execFileSync(program.pg_ctl, ["status", "-D", data], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

async function start() {
  const program = await programs();
  if (!fs.existsSync(path.join(data, "PG_VERSION"))) {
    console.log("[local database] Creating it in .postgres/");
    fs.mkdirSync(home, { recursive: true });
    execFileSync(program.initdb, ["-D", data, "-U", "raja", "-A", "trust", "-E", "UTF8", "--locale=C"], { stdio: "pipe" });
  }
  if (isRunning(program)) return;
  const log = path.join(home, "server.log");
  try {
    // stdio must be ignored: the database would keep our output open for as long as it runs
    execFileSync(program.pg_ctl, ["start", "-w", "-D", data, "-l", log, "-o", `-p ${PORT} -c listen_addresses=127.0.0.1`], {
      stdio: "ignore",
    });
  } catch {
    if (!isRunning(program)) throw new Error(`The local database did not start. See ${log}`);
  }
  console.log(`[local database] Running on port ${PORT}`);
}

const command = process.argv[2] || "start";
try {
  if (command === "stop") {
    const program = await programs();
    if (isRunning(program)) execFileSync(program.pg_ctl, ["stop", "-D", data, "-m", "fast"], { stdio: "ignore" });
  } else if (isOurs(databaseUrl())) {
    await start();
    if (command === "migrate") {
      const prisma = createRequire(import.meta.url).resolve("prisma/build/index.js");
      execFileSync(process.execPath, [prisma, "migrate", "deploy", `--schema=${path.join(root, "prisma/schema.prisma")}`], {
        cwd: root,
        env: { ...process.env, DATABASE_URL: databaseUrl() },
        stdio: ["ignore", "ignore", "inherit"],
      });
    }
  }
} catch (err) {
  console.error(`[local database] ${err.message}`);
  process.exit(1);
}
