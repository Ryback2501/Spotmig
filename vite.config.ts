import { defineConfig } from 'vitest/config'

import { contentSecurityPolicy } from './scripts/content-security-policy.ts'

export default defineConfig({
  base: './',
  plugins: [contentSecurityPolicy()],
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
  test: { include: ['tests/**/*.test.ts'] },
})
