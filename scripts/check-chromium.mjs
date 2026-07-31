import { existsSync } from "node:fs";

let playwright_test;
try {
  ({ default: playwright_test } = await import("../frontend/node_modules/@playwright/test/index.js"));
} catch {
  console.error("Verification requires the frontend Playwright dependency; run npm --prefix frontend ci first.");
  process.exit(1);
}

const chromium_path = playwright_test.chromium.executablePath();
if (!existsSync(chromium_path)) {
  console.error(`Verification requires installed Chromium at ${chromium_path}; run npm --prefix frontend exec playwright install chromium.`);
  process.exit(1);
}
console.log(`Chromium prerequisite is available: ${chromium_path}`);
