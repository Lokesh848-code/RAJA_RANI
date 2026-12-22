import { execFileSync } from "child_process";
import path from "path";
import { PrismaClient } from "@prisma/client";

const root = path.resolve(__dirname, "../../..");

/** Builds the temporary test database from the migrations, and removes it afterwards. */
export default function setup() {
  const url = process.env.TEST_DATABASE_URL!;
  const env = { ...process.env, DATABASE_URL: url };
  execFileSync(process.execPath, [path.join(root, "scripts/local-db.mjs")], { env, stdio: "inherit" });
  execFileSync(
    process.execPath,
    [require.resolve("prisma/build/index.js"), "migrate", "deploy", `--schema=${path.join(root, "prisma/schema.prisma")}`],
    { env, stdio: "pipe" }
  );
  return async () => {
    const { pathname } = new URL(url);
    const admin = new PrismaClient({ datasourceUrl: url.replace(pathname, "/postgres") });
    await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${pathname.slice(1)}" WITH (FORCE)`);
    await admin.$disconnect();
  };
}
