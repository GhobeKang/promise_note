import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  build: {
    rollupOptions: {
      output: {
        manualChunks(module_id) {
          if (module_id.includes("node_modules/@supabase")) return "supabase";
          if (module_id.includes("node_modules/react-router")) return "router";
          if (module_id.includes("node_modules/react") || module_id.includes("node_modules/@tanstack")) {
            return "react";
          }
          return undefined;
        },
      },
    },
  },
  plugins: [react()],
});
