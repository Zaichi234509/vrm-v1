import { defineConfig } from 'vitest/config';

/**
 * Tests target the pure-logic modules in `src/lib`, so there is no DOM, no Three.js,
 * no VRM model and no network. A separate config (instead of reusing `vite.config.ts`)
 * keeps the React/Tailwind plugin out of the test run and makes it explicit that these
 * tests run in plain Node.
 */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/__tests__/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/lib/harness.ts', 'src/lib/hutaoPersona.ts'],
      reporter: ['text', 'html'],
    },
  },
});
