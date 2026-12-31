import js from '@eslint/js'
import { defineConfig } from 'eslint/config'
import globals from 'globals'
import tseslint from 'typescript-eslint'

const browserGlobalsOutsideUi = [
  'document',
  'window',
  'navigator',
  'location',
  'localStorage',
  'sessionStorage',
  'indexedDB',
]

export default defineConfig(
  {
    ignores: ['dist/', 'node_modules/', 'playwright-report/', 'test-results/', '.claude/'],
  },
  js.configs.recommended,
  tseslint.configs.strict,
  {
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['*.config.{js,ts}'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['src/engine/**', 'src/spotify/**', 'src/fake/**'],
    rules: {
      'no-restricted-globals': ['error', ...browserGlobalsOutsideUi],
      'no-restricted-imports': ['error', { patterns: ['**/ui/**'] }],
    },
  },
)
