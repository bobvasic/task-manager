/**
 * App loader used by integration/smoke tests.
 *
 * The React app lives in `frontend/` (built by the frontend agent). Because
 * agents work in parallel, the app may not exist yet in this worktree.
 * `detectApp()` reports whether the React app is present and its
 * dependencies are installed; suites skip (with a clear reason) until it
 * lands, and activate automatically once the frontend branch is merged.
 *
 * Rendering boots the real Vite entry (frontend/src/main.tsx) into a #root
 * element, exactly like the browser does — so providers (ThemeProvider,
 * StrictMode, …) and styles are composed by the app itself. The app's own
 * `react`/`react-dom` copies are used via the vitest aliases in
 * vitest.config.ts, so the app and its renderer share one React instance.
 * Queries/assertions use the renderer-agnostic `@testing-library/dom`.
 *
 * Expected structure (Vite convention):
 *   - `frontend/index.html` with `<script type="module" src="/src/main.tsx">`
 *   - `frontend/src/main.tsx` mounting the app into `#root`
 *   - `frontend/node_modules` installed (`pnpm install` in frontend/)
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { waitFor } from '@testing-library/dom';
import { vi } from 'vitest';

export interface AppDetection {
  available: boolean;
  reason: string;
  entryPath: string | null;
}

export interface AppHandle {
  container: HTMLElement;
  unmount: () => Promise<void>;
}

const ROOT = process.cwd();

const activeHandles = new Set<AppHandle>();

/** React roots mounted by the app during `renderApp`. Each UI test file wraps
 * react-dom/client's createRoot via `vi.mock` (see tests/integration/app.test.tsx)
 * and registers the roots here so cleanupAppRoots can unmount them cleanly. */
const mountedRoots = new Set<{ unmount: () => void }>();

/** Called by the createRoot wrapper installed in the UI test files. */
export function registerRoot(root: { unmount: () => void }): void {
  mountedRoots.add(root);
}

/** Resolve the Vite module entry referenced by index.html (frontend first). */
function resolveViteEntry(): string | null {
  for (const htmlRel of ['frontend/index.html', 'index.html']) {
    try {
      const html = readFileSync(resolve(ROOT, htmlRel), 'utf8');
      const match = html.match(/<script[^>]*type=["']module["'][^>]*src=["']([^"']+)["']/i);
      if (!match) continue;
      const base = htmlRel === 'frontend/index.html' ? 'frontend/' : '';
      const entry = resolve(ROOT, base + match[1].replace(/^\.?\//, ''));
      if (existsSync(entry)) return entry;
    } catch {
      // keep looking
    }
  }
  return null;
}

export function detectApp(): AppDetection {
  const entry = resolveViteEntry();
  if (entry) {
    if (entry.startsWith('frontend/') && !existsSync(resolve(ROOT, 'frontend/node_modules/react'))) {
      return {
        available: false,
        reason:
          `${entry} exists but frontend dependencies are not installed. ` +
          'Run `pnpm install` inside frontend/ to activate the app tests.',
        entryPath: null,
      };
    }
    return { available: true, reason: 'ok', entryPath: entry };
  }
  return {
    available: false,
    reason:
      'No React app found. Expected a <script type="module" src="..."> Vite entry in ' +
      'frontend/index.html (or index.html) whose module mounts the app into #root ' +
      '(e.g. frontend/src/main.tsx, frontend/src/App.tsx). ' +
      'These tests activate automatically once the frontend-agent branch is merged.',
    entryPath: null,
  };
}

/**
 * Render the app fresh (cleaning up any previous render) and return a handle
 * to the mounted tree. Throws when the app is not available.
 */
export async function renderApp(): Promise<AppHandle> {
  const detection = detectApp();
  if (!detection.available || !detection.entryPath) {
    throw new Error(`Cannot render the app: ${detection.reason}`);
  }

  // Boot the real entry module: it mounts itself into #root (the same
  // bootstrap the browser runs, including providers and StrictMode).
  const rootElement = document.createElement('div');
  rootElement.id = 'root';
  document.body.appendChild(rootElement);

  // Reset the module registry so the entry re-executes its bootstrap on
  // every render (the module cache would otherwise swallow repeated
  // imports within the same test file).
  vi.resetModules();
  await import(/* @vite-ignore */ detection.entryPath);

  // React 19 flushes the concurrent root asynchronously; wait until the
  // app actually mounted into the container.
  await waitFor(() => {
    if (rootElement.childElementCount === 0) {
      throw new Error('app did not mount into #root');
    }
  });

  const handle: AppHandle = {
    container: rootElement,
    unmount: async () => {
      activeHandles.delete(handle);
      rootElement.remove();
    },
  };
  activeHandles.add(handle);
  return handle;
}

/** Unmount every rendered app (used by the global afterEach cleanup). */
export async function cleanupAppRoots(): Promise<void> {
  // Unmount the React roots first (React 19's unmount flushes synchronously);
  // removing the DOM while React still has a scheduled commit is what caused
  // "NotFoundError: node to be removed is not a child" teardown noise.
  for (const root of mountedRoots) {
    try {
      root.unmount();
    } catch {
      // The root may already be gone; detaching the container below is the
      // backstop either way.
    }
  }
  mountedRoots.clear();

  const handles = [...activeHandles];
  for (const handle of handles) {
    await handle.unmount();
  }
  document.body.innerHTML = '';
}

/** Render the app and force a full remount (used to simulate a page reload). */
export async function rerenderApp(): Promise<AppHandle> {
  await cleanupAppRoots();
  return renderApp();
}
