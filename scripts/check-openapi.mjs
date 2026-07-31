import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const uv_cache_directory = process.env.UV_CACHE_DIR ?? resolve(".uv-cache");
const result = spawnSync(
  "uv",
  [
    "run",
    "--project",
    "backend",
    "python",
    "backend/scripts/export_openapi.py",
    "--check",
  ],
  {
    env: { ...process.env, UV_CACHE_DIR: uv_cache_directory },
    stdio: "inherit",
    shell: process.platform === "win32",
  },
);
process.exit(result.status ?? 1);
