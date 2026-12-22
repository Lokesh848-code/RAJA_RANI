import { defineConfig } from "vitest/config";

// Tests create their own players, teams and matches. They get a temporary database on the
// project's local PostgreSQL (or on TEST_DATABASE_SERVER), so none of that ever reaches the
// real one named in .env.
const server = process.env.TEST_DATABASE_SERVER || "postgresql://raja@127.0.0.1:5544";
const url = `${server}/raja_rani_test_${process.pid}`;
process.env.TEST_DATABASE_URL = url;

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    env: { DATABASE_URL: url },
    globalSetup: ["./test/globalSetup.ts"],
  },
});
