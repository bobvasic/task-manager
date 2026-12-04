import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const FRONTEND = fileURLToPath(new URL('./frontend', import.meta.url));
const FRONTEND_REACT = fileURLToPath(new URL('./frontend/node_modules/react', import.meta.url));

/**
 * The React app lives in `frontend/` (Vite + pnpm). When it is present, the
 * harness resolves the app's own `@/` alias and pins `react`/`react-dom` to
 * the app's installed copies so Testing Library and the app share one React
 * instance (avoids "Invalid hook call" from duplicate React copies).
 *
 * The backend data layer lives in `src/lib/tasks/` and uses only relative
 * imports, so it needs no aliasing.
 */
const frontendPresent = existsSync(fileURLToPath(new URL('./frontend/src', import.meta.url)));
const frontendDepsInstalled = frontendPresent && existsSync(FRONTEND_REACT);

export default defineConfig({
  server: {
    fs: {
      // The frontend is a separate Vite/pnpm project; allow the harness to
      // follow symlinks outside the workspace (pnpm store, worktree links)
      // when resolving app modules and dependencies.
      allow: ['/'],
    },
  },
  resolve: {
    alias: [
      ...(frontendPresent
        ? [{ find: /^@\//, replacement: `${FRONTEND}/src/` }]
        : []),
      ...(frontendDepsInstalled
        ? [
            { find: /^react$/, replacement: FRONTEND_REACT },
            { find: /^react\/(.+)$/, replacement: `${FRONTEND_REACT}/$1` },
            {
              find: /^react-dom$/,
              replacement: fileURLToPath(new URL('./frontend/node_modules/react-dom', import.meta.url)),
            },
            {
              find: /^react-dom\/(.+)$/,
              replacement: `${fileURLToPath(new URL('./frontend/node_modules/react-dom', import.meta.url))}/$1`,
            },
          ]
        : []),
    ],
  },
  test: {
    environment: 'jsdom',
    environmentOptions: {
      jsdom: {
        // A non-opaque origin is required for jsdom to expose localStorage.
        url: 'http://localhost/',
      },
    },
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
    restoreMocks: true,
    clearMocks: true,
    testTimeout: 15000,
    coverage: {
      provider: 'v8',
      include: ['frontend/src/**', 'src/**'],
      exclude: ['**/components/ui/**', '**/main.*', '**/vite-env.d.ts'],
      reporter: ['text', 'html'],
    },
  },
});
