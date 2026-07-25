import { defineConfig, mergeConfig } from "vite";

import vite_config from "./vite.config.js";

export default mergeConfig(
  vite_config,
  defineConfig({
    test: {
      environment: "jsdom",
      globals: true,
      setupFiles: ["./src/test/setup.js"],
      exclude: ["e2e/**", "node_modules/**", "dist/**"],
    },
  }),
);