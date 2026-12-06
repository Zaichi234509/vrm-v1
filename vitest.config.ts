import { defineConfig } from 'vitest/config';

/**
 * Pure-logic tests run in Node by default. Component suites opt into jsdom with a
 * file-level environment directive and mock the 3D stage and provider.
 */
export default defineConfig({
  esbuild: { jsx: 'automatic' },
  test: {
    environment: 'node',
    include: ['src/**/__tests__/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      include: ['src/lib/harness.ts', 'src/lib/hutaoPersona.ts', 'src/lib/vrm/*.ts', 'src/lib/voice/*.ts'],
      reporter: ['text', 'html'],
    },
  },
});
