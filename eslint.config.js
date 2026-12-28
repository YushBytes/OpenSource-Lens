import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default defineConfig(
  globalIgnores([
    'backend',
    '.output',
    '.wxt',
    'playwright-report',
    'test-results',
  ]),
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  // Scoped to src: Playwright fixtures have a `use` callback that is not a hook.
  { files: ['src/**'], extends: [reactHooks.configs.flat.recommended] },
  {
    languageOptions: {
      parserOptions: {
        projectService: { allowDefaultProject: ['eslint.config.js'] },
      },
    },
  },
);
