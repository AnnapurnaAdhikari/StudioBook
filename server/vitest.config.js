import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    fileParallelism: false,
    globalSetup: './tests/globalSetup.js',
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: 'file:./test.db',
      JWT_SECRET: 'test-only-secret-value-that-is-long-enough-12345',
      JWT_EXPIRES_IN: '1h',
      CLIENT_ORIGIN: 'http://localhost:5173',
    },
    testTimeout: 20000,
    hookTimeout: 30000,
  },
});
