import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/{unit,security,integration,contract}/**/*.test.ts'],
    // Tests that need workerd and real bindings run under vitest.workers.config.ts instead.
    exclude: ['**/node_modules/**', 'tests/**/*.workers.test.ts'],
    environment: 'node',
    // Property-based tests get a fixed seed in CI so failures are reproducible.
    sequence: { shuffle: false },
    coverage: {
      provider: 'v8',
      // AGENTS.md §10.4: ~90% on domain and application. Pure interface helpers are held to the same bar.
      include: [
        'src/domain/**/*.ts',
        'src/application/**/*.ts',
        'src/interface/http/**/*.ts',
        'src/interface/routes/**/*.ts',
        'src/server/env.ts',
      ],
      exclude: ['**/*.d.ts'],
      thresholds: { lines: 90, branches: 90, functions: 90, statements: 90 },
      reporter: ['text', 'html', 'lcov'],
    },
  },
});
