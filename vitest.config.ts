import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Unit-test runner (Testing Contract): Vitest 2 + jsdom + Testing Library.
// Coverage floor (NFR5.1): lines >= 80 — verified by Build and Test over the
// full suite via `npm run test:coverage`; never lowered to make a step pass.
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**'],
      thresholds: { lines: 80 },
    },
  },
});
