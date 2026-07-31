import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

function run_command(command, command_arguments, command_options = {}) {
  const command_result = spawnSync(command, command_arguments, {
    stdio: "inherit",
    shell: process.platform === "win32",
    ...command_options,
  });
  if (command_result.error || command_result.status !== 0) {
    throw new Error(`Verification command failed: ${command} ${command_arguments.join(" ")}`);
  }
}

function require_directory(directory_path, install_command) {
  if (!existsSync(directory_path)) {
    console.error(`Verification requires ${directory_path}; run ${install_command} first.`);
    process.exit(1);
  }
}

function verify_runtime_prerequisites() {
  require_directory("node_modules", "npm ci");
  require_directory("frontend/node_modules", "npm --prefix frontend ci");
  run_command("docker", ["info"], { stdio: "ignore" });
  run_command("node", ["scripts/check-chromium.mjs"]);
}

function run_database_job() {
  run_command("npm", ["run", "db:start"]);
  try {
    run_command("npm", ["run", "db:lint"]);
    run_command("npm", ["exec", "supabase", "--", "test", "db", "--local"]);
  } finally {
    run_command("npm", ["run", "db:stop"]);
  }
}

function main() {
  verify_runtime_prerequisites();
  run_command("node", ["scripts/check-loose-dependencies.mjs"]);
  run_command("npm", ["--prefix", "frontend", "run", "lint"]);
  run_command("npm", ["--prefix", "frontend", "run", "check:unused"]);
  run_command("npm", ["--prefix", "frontend", "run", "check:react"]);
  run_command("npm", ["--prefix", "frontend", "run", "test:unit"]);
  run_command("npm", ["--prefix", "frontend", "run", "build"]);
  run_command("uv", ["sync", "--project", "backend", "--locked", "--all-groups"]);
  run_command("uv", ["run", "ruff", "check", "."], { cwd: "backend" });
  run_command("uv", ["run", "ruff", "format", "--check", "."], { cwd: "backend" });
  run_command("uv", ["run", "mypy", "src"], { cwd: "backend" });
  run_command("uv", ["run", "pytest", "-q"], { cwd: "backend" });
  run_command("node", ["scripts/check-openapi.mjs"]);
  run_command("node", ["scripts/scan-secrets.mjs"]);
  run_database_job();
  console.log("All local quality jobs passed.");
}

try {
  main();
} catch (error) {
  if (error instanceof Error) console.error(error.message);
  process.exit(1);
}
