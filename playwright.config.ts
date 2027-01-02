import { defineConfig, devices } from '@playwright/test'

const previewAddress = 'http://127.0.0.1:4173/Spotmig/'
const developmentAddress = 'http://127.0.0.1:5173/'
const closedAddress = 'http://127.0.0.1:9'

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: true,
  fullyParallel: true,
  workers: '150%',
  reporter: 'list',
  use: {
    baseURL: previewAddress,
    serviceWorkers: 'block',
    proxy: { server: closedAddress, bypass: '127.0.0.1,localhost' },
  },
  webServer: [
    {
      command: 'npm run build && npm run preview:pages',
      url: previewAddress,
      reuseExistingServer: false,
    },
    { command: 'npm run dev', url: developmentAddress, reuseExistingServer: true },
  ],
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'], deviceScaleFactor: 1 },
      grepInvert: /@chromium-only/,
    },
  ],
})
