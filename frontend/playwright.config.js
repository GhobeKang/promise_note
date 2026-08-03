import { defineConfig, devices } from "@playwright/test";

const dev_server_environment = {
  VITE_DISABLE_REACT_DEVTOOLS: "1",
  VITE_E2E_AUTH_MODE: "authenticated",
  VITE_FASTAPI_BASE_URL: "http://127.0.0.1:4173",
  VITE_SUPABASE_PUBLISHABLE_KEY: "e2e-publishable-key",
  VITE_SUPABASE_URL: "https://e2e.supabase.co",
};

const dev_server_command = [
  JSON.stringify(process.execPath),
  JSON.stringify("./node_modules/vite/bin/vite.js"),
  "--host 127.0.0.1",
  "--port 4173",
].join(" ");

const viewport_projects = [
  { height: 812, name: "width-375", width: 375 },
  { height: 1024, name: "width-768", width: 768 },
  { height: 900, name: "width-1280", width: 1280 },
];

export default defineConfig({
  expect: {
    timeout: 5000,
  },
  outputDir: "../.omo/evidence/task-8-korean-mobile-app-ui/playwright-output",
  testDir: "./e2e",
  timeout: 30000,
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "retain-on-failure",
  },
  webServer: {
    command: dev_server_command,
    env: dev_server_environment,
    port: 4173,
    reuseExistingServer: !process.env.CI,
    timeout: 90000,
  },
  projects: viewport_projects.map((project) => ({
    name: project.name,
    use: {
      ...devices["Desktop Chrome"],
      deviceScaleFactor: 1,
      viewport: { height: project.height, width: project.width },
    },
  })),
});
