import { defineConfig, devices } from '@playwright/test'

const previewAddress = 'http://127.0.0.1:4173/Spotmig/'
const developmentAddress = 'http://127.0.0.1:5173/'

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: true,
  reporter: 'list',
  use: { baseURL: previewAddress, serviceWorkers: 'block' },
  webServer: [
    {
      command: 'npm run build && npm run preview:pages',
      url: previewAddress,
      reuseExistingServer: false,
    },
    { command: 'npm run dev', url: developmentAddress, reuseExistingServer: true },
  ],
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
