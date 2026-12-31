import { defineConfig, devices } from '@playwright/test'

const previewAddress = 'http://127.0.0.1:4173/'

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: true,
  reporter: 'list',
  use: { baseURL: previewAddress },
  webServer: {
    command: 'npm run build && npm run preview',
    url: previewAddress,
    reuseExistingServer: false,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
