import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // Plugin repositories own their dependency graphs and test configs. The
    // desktop root suite must not collect their upstream tests implicitly.
    include: ['src/**/*.test.ts'],
    exclude: ['plugins/**', 'node_modules/**', '.runtime/**', 'out/**', 'dist/**'],
  },
})
