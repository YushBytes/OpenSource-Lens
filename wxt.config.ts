import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'src',
  // Explicit imports only: every dependency of a module is visible in the file.
  imports: false,
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'OpenSource Lens',
    // Adding a permission needs a justification in docs/SECURITY_AND_PRIVACY.md.
  },
  vite: () => ({ plugins: [tailwindcss()] }),
});
