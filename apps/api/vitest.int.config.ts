import { defineConfig } from 'vitest/config';

/** Integration tests: require DynamoDB Local (docker compose up -d). */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.int.test.ts'],
    testTimeout: 30_000,
    hookTimeout: 60_000,
    fileParallelism: false,
  },
});
