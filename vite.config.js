import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The extension loads dist/ unpacked, so entry filenames have to stay stable
// for manifest.json to point at them.
export default defineConfig({
  // Extension pages load from chrome-extension://, so keep asset URLs relative.
  base: "./",
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        popup: "popup.html",
        background: "src/background.js",
      },
      output: { entryFileNames: "[name].js" },
    },
  },
});
