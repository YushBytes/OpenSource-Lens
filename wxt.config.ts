import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';
import { API_URL, GITHUB_API_URL } from './src/lib/config';

// Public half of a key pair. It fixes the extension ID, which the sign-in service checks:
// lheaecibbogncgheeogiomgcmkakdbgn
const PUBLIC_KEY =
  'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAxDj/kwQCOYGzxirmfiL35acKRtuvCEjU1pS16MuzoW3xiLJD7tfZI2H9yP+M6m34lyYVvfBn9AQgcd/uhNxQVn03IR6RehZJTjRSnXTmAIrmgLrsTpARQcicThfXuaq2GV0lmz4247nGGrOCGDm4IZNDGanql6o/svuG2XnXmw3u5vY4Ybt4Q6UeHDRaqlTeS0wgotkQ3vSzQj1j28JGJ8jUQor1S9VCt6zPw4sEV+s/jVa5tX9/eEYWMKZJlG9+1Ye+rEnA4BfnaUN7VXe1HPwHKZyMdfALqRpF4i7pq0hEeix2DgqhqgFSP1frTKTOgRMXEynAqoxXyOXmP8G5AQIDAQAB';

// Read here, not from the constants: .env files load after this module does.
const service = () => process.env.WXT_API_URL ?? API_URL;

export default defineConfig({
  srcDir: 'src',
  // Explicit imports only: every dependency of a module is visible in the file.
  imports: false,
  modules: ['@wxt-dev/module-react'],
  manifest: ({ mode }) => ({
    name: 'OpenSource Lens',
    // The store refuses a key and gives the extension its own ID. See docs/release/RELEASE.md.
    ...(process.env.LENS_STORE !== '1' && { key: PUBLIC_KEY }),
    // The oldest version that the browser tests passed on. See docs/release/RELEASE.md.
    minimum_chrome_version: '159',
    // Every entry here needs a justification in docs/SECURITY_AND_PRIVACY.md.
    permissions: [
      ...(service() ? ['identity'] : []),
      'storage',
      'sidePanel',
      'alarms',
    ],
    // Asked for only when someone turns on messages for what they watch.
    optional_permissions: ['notifications'],
    host_permissions: ['https://github.com/*'],
    // The dev server needs its own looser policy.
    ...(mode !== 'development' && {
      content_security_policy: {
        extension_pages: [
          "default-src 'none'",
          "script-src 'self'",
          "style-src 'self'",
          "font-src 'self' data:",
          "img-src 'self' https://avatars.githubusercontent.com",
          `connect-src ${[
            service(),
            process.env.WXT_GITHUB_API_URL ?? GITHUB_API_URL,
          ]
            .filter(Boolean)
            .map((url) => new URL(url).origin)
            .join(' ')}`,
          "base-uri 'none'",
          "form-action 'none'",
          "frame-ancestors 'none'",
        ].join('; '),
      },
    }),
  }),
  vite: () => ({ plugins: [tailwindcss()] }),
});
