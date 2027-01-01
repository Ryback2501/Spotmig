import { defineConfig, devices } from '@playwright/test'

const previewAddress = 'http://127.0.0.1:4173/Spotmig/'

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: true,
  reporter: 'list',
  use: { baseURL: previewAddress },
  webServer: {
    command: 'npm run build && npm run preview:pages',
    url: previewAddress,
    reuseExistingServer: false,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
