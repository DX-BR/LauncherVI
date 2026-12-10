import { defineConfig } from '@playwright/test'

// Testes ponta a ponta do app Electron (etapa 10). Rodam sobre out/: `npm run e2e` faz o build antes.
export default defineConfig({
  testDir: 'e2e',
  timeout: 120_000,
  expect: { timeout: 15_000 },
  // Um app por vez: cada teste abre o Electron com pastas próprias, mas a máquina é uma só.
  workers: 1,
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { trace: 'retain-on-failure', screenshot: 'only-on-failure' }
})
