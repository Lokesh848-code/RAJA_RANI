import { execFileSync } from "child_process";
import fs from "fs";
import path from "path";

/** Builds the temporary test database from the migrations, and removes it afterwards. */
export default function setup() {
  const file = process.env.TEST_DATABASE_FILE!;
  const schema = path.resolve(__dirname, "../../../prisma/schema.prisma");
  execFileSync(process.execPath, [require.resolve("prisma/build/index.js"), "migrate", "deploy", `--schema=${schema}`], {
    env: { ...process.env, DATABASE_URL: `file:${file}` },
    stdio: "pipe",
  });
  return () => {
    for (const suffix of ["", "-journal", "-wal", "-shm"]) fs.rmSync(file + suffix, { force: true });
  };
}
