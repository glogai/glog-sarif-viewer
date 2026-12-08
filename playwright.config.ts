import { defineConfig, devices } from "@playwright/test";

// Use a dedicated port so e2e runs never collide with a dev server on the app's default 8081.
// --bypass-lock lets that second Vite server start, since Vite allows one per project by default.
const PORT = process.env.GLOG_SARIF_PORT || "5199";

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure", screenshot: "only-on-failure" },
  webServer: {
    command: `npx vite --port ${PORT} --strictPort --bypass-lock`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
