import { defineConfig, devices } from "@playwright/test";

const dev_server_command = process.platform === "win32"
  ? "set VITE_DISABLE_REACT_DEVTOOLS=1&& npm run build && npm run dev -- --host 127.0.0.1 --port 4173"
  : "VITE_DISABLE_REACT_DEVTOOLS=1 npm run build && VITE_DISABLE_REACT_DEVTOOLS=1 npm run dev -- --host 127.0.0.1 --port 4173";

export default defineConfig({
  testDir: "./e2e",
  use: {
    baseURL: "http://127.0.0.1:4173",
  },
  webServer: {
    command: dev_server_command,
    port: 4173,
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
