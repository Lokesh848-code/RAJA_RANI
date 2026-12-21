import os from "os";
import path from "path";
import { defineConfig } from "vitest/config";

// Tests create their own players, teams and matches. They get a temporary database,
// so none of that ever reaches the real one named in .env.
const file = path.join(os.tmpdir(), `raja-rani-test-${process.pid}.db`).replace(/\\/g, "/");
process.env.TEST_DATABASE_FILE = file;

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    env: { DATABASE_URL: `file:${file}` },
    globalSetup: ["./test/globalSetup.ts"],
  },
});
