import { defineConfig } from '@playwright/test';

const API = 'http://127.0.0.1:8765';
const GITHUB = 'http://127.0.0.1:8766';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  webServer: [
    {
      command: 'node e2e/fake-github.ts',
      url: `${GITHUB}/api/users/octocat`,
      reuseExistingServer: false,
    },
    {
      // The real sign-in service and database, pointed at the stand-in for GitHub.
      command:
        'uv run alembic upgrade head && uv run uvicorn app.main:create_app --factory --port 8765 --no-access-log',
      cwd: 'backend',
      url: `${API}/health`,
      reuseExistingServer: false,
      env: {
        LENS_DATABASE_URL:
          process.env.LENS_E2E_DATABASE_URL ??
          'postgresql+asyncpg://lens:lens@127.0.0.1:5433/lens_e2e',
        LENS_GITHUB_CLIENT_ID: 'e2e',
        LENS_GITHUB_CLIENT_SECRET: 'e2e-not-a-secret',
        // A fixed key for throwaway test tokens only.
        LENS_TOKEN_KEYS: `["${Buffer.alloc(32, 'e2e').toString('base64url')}="]`,
        LENS_EXTENSION_IDS: '["lheaecibbogncgheeogiomgcmkakdbgn"]',
        LENS_PUBLIC_URL: API,
        LENS_GITHUB_WEB_URL: GITHUB,
        LENS_GITHUB_API_URL: `${GITHUB}/api`,
        LENS_AI_PROVIDER: 'anthropic',
        LENS_AI_API_KEY: 'e2e-not-a-key',
        LENS_AI_MODEL: 'test-model',
        LENS_AI_INPUT_PRICE: '0.1',
        LENS_AI_OUTPUT_PRICE: '0.5',
        LENS_AI_USD_PER_DAY: '1000',
        LENS_AI_USD_PER_MONTH: '1000',
        LENS_AI_BASE_URL: GITHUB,
        LENS_AI_REQUESTS_PER_DAY: '1000',
        LENS_AI_TOTAL_REQUESTS_PER_DAY: '100000',
        LENS_AUTH_REQUESTS_PER_MINUTE: '1000',
      },
    },
  ],
});
