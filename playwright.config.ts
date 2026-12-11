import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60000,
  use: {
    baseURL: "http://localhost:3010",
    trace: "off",
  },
  webServer: {
    command: "npx next dev --port 3010",
    url: "http://localhost:3010/sign-in",
    reuseExistingServer: !process.env.CI,
    timeout: 120000,
  },
});
