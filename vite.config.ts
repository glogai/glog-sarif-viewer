import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import precacheManifest from "./vite-plugin-precache-manifest.ts";
import thirdPartyNotices from "./vite-plugin-third-party-notices.ts";

// https://vitejs.dev/config/
export default defineConfig({
  // Local only by default: the dev server serves project files and should not face the network.
  // Use `npm run dev -- --host` to test from another device.
  server: {
    port: 8081,
  },
  plugins: [react(), tailwindcss(), precacheManifest(), thirdPartyNotices()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
});
