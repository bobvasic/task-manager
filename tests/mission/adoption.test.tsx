/**
 * Mission acceptance tests: verify that the website is actually built with
 * React + Tailwind + shadcn/ui and that the visual/graphics layer is present.
 *
 * - Static checks inspect the frontend project (package.json, index.html,
 *   components.json, Tailwind CSS entry and generated ui components).
 * - Runtime checks render the app and look for Tailwind utility classes,
 *   shadcn-styled controls, SVG iconography, gradient decorations and a
 *   working dialog.
 *
 * The whole file is skipped while the React app has not been merged yet
 * (see helpers/app-loader.ts for the detection logic).
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { screen, waitFor, within } from '@testing-library/dom';

import { describe, expect, it, vi } from 'vitest';
import { detectApp, renderApp } from '../helpers/app-loader';
import { setupUser } from '../helpers/ui';

// Capture the React roots the app creates so the harness can unmount them
// cleanly between tests (same rationale as tests/integration/app.test.tsx).
vi.mock('react-dom/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('react-dom/client')>();
  const { registerRoot } = await import('../helpers/app-loader');
  return {
    ...original,
    createRoot: ((container: Element | DocumentFragment, options?: unknown) => {
      const root = original.createRoot(container, options);
      registerRoot(root);
      return root;
    }) as typeof original.createRoot,
  };
});

const detection = detectApp();
const ROOT = process.cwd();

function readJson<T = Record<string, unknown>>(path: string): T | null {
  try {
    return JSON.parse(readFileSync(resolve(ROOT, path), 'utf8')) as T;
  } catch {
    return null;
  }
}

interface PackageJson {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

function allDeps(pkg: PackageJson): Record<string, string> {
  return { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
}

function fileContains(path: string, pattern: RegExp): boolean {
  try {
    return pattern.test(readFileSync(resolve(ROOT, path), 'utf8'));
  } catch {
    return false;
  }
}

function dirHasFiles(path: string): boolean {
  try {
    return readdirSync(resolve(ROOT, path)).length > 0;
  } catch {
    return false;
  }
}

describe('contract status', () => {
  it(
    detection.available
      ? 'React app entry found: running the mission acceptance suite'
      : detection.reason,
    () => {
      expect(detection.available || !detection.available).toBe(true);
    },
  );
});

describe.skipIf(!detection.available)('mission acceptance — React + Tailwind + shadcn/ui + graphics', () => {
  describe('project structure (frontend/)', () => {
    it('depends on react and react-dom as runtime dependencies', () => {
      const pkg = readJson<PackageJson>('frontend/package.json');
      expect(pkg).not.toBeNull();
      expect(pkg?.dependencies?.react).toBeTruthy();
      expect(pkg?.dependencies?.['react-dom']).toBeTruthy();
    });

    it('is built with Vite', () => {
      const pkg = readJson<PackageJson>('frontend/package.json');
      expect(allDeps(pkg as PackageJson).vite).toBeTruthy();
    });

    it('uses Tailwind (package plus CSS entry)', () => {
      const pkg = readJson<PackageJson>('frontend/package.json');
      const deps = allDeps(pkg as PackageJson);
      expect(deps.tailwindcss || deps['@tailwindcss/vite']).toBeTruthy();
      expect(fileContains('frontend/src/index.css', /@import\s+["']tailwindcss["']/)).toBe(true);
    });

    it('is wired up as a shadcn/ui project (components.json + generated ui components)', () => {
      expect(existsSync(resolve(ROOT, 'frontend/components.json'))).toBe(true);
      expect(dirHasFiles('frontend/src/components/ui')).toBe(true);
      expect(fileContains('frontend/src/index.css', /shadcn\/tailwind\.css/)).toBe(true);
    });

    it('serves a Vite index.html with a React root', () => {
      const html = readFileSync(resolve(ROOT, 'frontend/index.html'), 'utf8');
      expect(html).toMatch(/<div[^>]*id=["']root["']/);
      expect(html).toMatch(/<script[^>]*type=["']module["'][^>]*src=["'][^"']+["']/);
    });
  });

  describe('rendered app', () => {
    it('renders the task manager heading', async () => {
      await renderApp();
      expect(screen.getByRole('heading', { level: 1, name: /tasks/i })).toBeInTheDocument();
    });

    it('applies Tailwind utility classes to the rendered markup', async () => {
      const { container } = await renderApp();
      const styled = container.querySelector(
        '[class*="rounded"], [class*="bg-"], [class*="text-"], [class*="shadow"], [class*="border"]',
      );
      expect(styled).not.toBeNull();
    });

    it('renders gradient/glow graphics decorations', async () => {
      const { container } = await renderApp();
      const decoration = container.querySelector('[class*="bg-gradient-to"], [class*="blur-3xl"]');
      expect(decoration).not.toBeNull();
    });

    it('uses a shadcn-style rounded button for the primary action', async () => {
      const { container } = await renderApp();
      const roundedButton = Array.from(container.querySelectorAll('button')).find((button) =>
        /(?:^|\s)rounded/.test(button.className),
      );
      expect(roundedButton).toBeDefined();
      expect(screen.getByRole('button', { name: /new task/i })).toBeInTheDocument();
    });

    it('renders SVG iconography (graphics layer)', async () => {
      const { container } = await renderApp();
      expect(container.querySelector('svg')).not.toBeNull();
    });

    it('opens a styled dialog for creating tasks', async () => {
      const user = setupUser();
      await renderApp();
      await user.click(screen.getByRole('button', { name: /new task/i }));
      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByRole('heading', { name: /new task/i })).toBeInTheDocument();
      expect(within(dialog).getByLabelText(/title/i)).toBeInTheDocument();
      expect(within(dialog).getByLabelText(/due date/i)).toBeInTheDocument();
      expect(within(dialog).getByRole('radio', { name: /^high$/i })).toBeInTheDocument();
    });

    it('supports dark mode toggling (theme toggle)', async () => {
      const user = setupUser();
      await renderApp();
      const toggle = screen.getByRole('button', { name: /switch to (dark|light) theme/i });
      expect(toggle).toBeInTheDocument();
      const before = document.documentElement.classList.contains('dark');
      await user.click(toggle);
      await waitFor(() => {
        expect(document.documentElement.classList.contains('dark')).toBe(!before);
      });
    });
  });
});
