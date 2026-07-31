import { defineConfig, mergeConfig } from "vite";

import vite_config from "./vite.config.js";

export default mergeConfig(
  vite_config,
  defineConfig({
    define: {
      "import.meta.env.VITE_FASTAPI_BASE_URL": JSON.stringify("http://localhost:8000"),
      "import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY": JSON.stringify("test-publishable-key"),
      "import.meta.env.VITE_SUPABASE_URL": JSON.stringify("https://example.supabase.co"),
    },
    test: {
      environment: "jsdom",
      globals: true,
      setupFiles: ["./src/test/setup.js"],
      exclude: ["e2e/**", "node_modules/**", "dist/**"],
    },
  }),
);
