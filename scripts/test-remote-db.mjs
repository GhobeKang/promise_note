import { spawnSync } from "node:child_process";

const database_url = process.env.SUPABASE_DB_URL;
if (!database_url) {
  console.error("SUPABASE_DB_URL is required for remote database tests.");
  console.error("Provide a percent-encoded Supabase Postgres connection string.");
  process.exit(1);
}

const result = spawnSync(
  "supabase",
  ["test", "db", "--db-url", database_url],
  { stdio: "inherit", shell: process.platform === "win32" },
);

if (result.error) {
  console.error("Unable to run Supabase database tests: " + result.error.message);
  process.exit(1);
}

process.exit(result.status ?? 1);
