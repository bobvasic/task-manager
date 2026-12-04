/**
 * Deployment readiness tests for the "commit, push and deploy" mission.
 *
 * What is verified:
 *   1. Production build integrity — when `frontend/dist/index.html` exists
 *      (run `pnpm build` inside frontend/), the artifact must be a coherent
 *      SPA: React root, module entry, all referenced scripts/styles present,
 *      no dev-server leftovers. Broken artifacts FAIL these tests.
 *   2. Boot smoke test — the built entry module is imported into jsdom and
 *      must actually mount the app into #root, proving the published bundle
 *      runs (not just that it exists).
 *   3. Static-host header files — if an `_headers` file exists (Netlify /
 *      Cloudflare Pages convention), it must carry a Content-Security-Policy
 *      and X-Content-Type-Options. A present-but-broken file fails.
 *   4. Strict subpath mode — `STRICT_SUBPATH=1 npm run test:deploy` becomes a
 *      gate for GitHub-Pages-style subpath hosting: asset URLs must be
 *      relative and `vite.config.ts` must set `base: './'`.
 *   5. Readiness report — an always-green informational test that prints the
 *      deployment checklist (base path, headers, CSP meta, dist presence)
 *      so the deploy step has actionable signals in the CI log.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { waitFor } from '@testing-library/dom';
import { describe, expect, it, vi } from 'vitest';

const ROOT = process.cwd();
const DIST = resolve(ROOT, 'frontend/dist');
const STRICT_SUBPATH = process.env.STRICT_SUBPATH === '1';

function readRel(path: string): string | null {
  try {
    return readFileSync(resolve(ROOT, path), 'utf8');
  } catch {
    return null;
  }
}

const builtHtml = existsSync(resolve(DIST, 'index.html')) ? readRel('frontend/dist/index.html') : null;

/** All files under a directory, as paths relative to that directory. */
function walkFiles(dir: string): string[] {
  const out: string[] = [];
  const visit = (current: string) => {
    for (const entry of readdirSync(current)) {
      const full = join(current, entry);
      if (statSync(full).isDirectory()) visit(full);
      else out.push(full.replace(dir, '').replace(/^[/\\]/, ''));
    }
  };
  visit(dir);
  return out;
}

/** script/link references found in an HTML string. */
function assetRefs(html: string): Array<{ tag: string; ref: string }> {
  const refs: Array<{ tag: string; ref: string }> = [];
  const scriptRe = /<script[^>]*src=["']([^"']+)["']/gi;
  const linkRe = /<link[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["']/gi;
  let match: RegExpExecArray | null;
  while ((match = scriptRe.exec(html)) !== null) {
    refs.push({ tag: 'script', ref: match[1] as string });
  }
  while ((match = linkRe.exec(html)) !== null) {
    refs.push({ tag: 'stylesheet', ref: match[1] as string });
  }
  return refs;
}

/** Strip query/hash, a leading "./" and leading slashes → path relative to dist/. */
function refToRelative(ref: string): string {
  return ref.split('?')[0]!.split('#')[0]!.replace(/^\.\//, '').replace(/^\/+/, '');
}

const headersFiles = ['_headers', 'public/_headers', 'frontend/_headers', 'frontend/public/_headers'].filter(
  (path) => existsSync(resolve(ROOT, path)),
);

const HEADER_FILE = headersFiles[0] ?? null;
const headersContent = HEADER_FILE ? readRel(HEADER_FILE) : null;

describe('contract status', () => {
  it('reports what the deployment suite can see in this worktree', () => {
    console.log(
      `[deploy] dist=${builtHtml ? 'present' : 'absent'} headers=${HEADER_FILE ?? 'absent'} strictSubpath=${STRICT_SUBPATH}`,
    );
    expect(true).toBe(true);
  });
});

describe.skipIf(!builtHtml)('production build (frontend/dist)', () => {
  it('index.html carries the React root and a module entry script', () => {
    expect(builtHtml).toMatch(/<div[^>]*id=["']root["']/);
    expect(builtHtml).toMatch(/<script[^>]*type=["']module["'][^>]*src=["'][^"']+["']/);
  });

  it('every referenced script and stylesheet resolves to a real file inside dist', () => {
    const files = new Set(walkFiles(DIST));
    for (const { tag, ref } of assetRefs(builtHtml as string)) {
      if (/^(https?:|data:|#)/.test(ref)) continue;
      const relative = refToRelative(ref);
      expect(
        files.has(relative),
        `${tag} reference "${ref}" has no matching file in frontend/dist (${relative})`,
      ).toBe(true);
    }
  });

  it('ships at least one JavaScript bundle', () => {
    expect(walkFiles(DIST).some((file) => file.endsWith('.js'))).toBe(true);
  });

  it('contains no dev-server leftovers (/src/ module references)', () => {
    expect(builtHtml).not.toMatch(/src=["']\/src\//);
  });

  it('boots the built bundle and mounts the app into #root', async () => {
    const match = (builtHtml as string).match(
      /<script[^>]*type=["']module["'][^>]*src=["']([^"']+)["']/i,
    );
    expect(match).not.toBeNull();
    const entry = resolve(DIST, refToRelative(match![1] as string));
    expect(existsSync(entry)).toBe(true);

    const root = document.createElement('div');
    root.id = 'root';
    document.body.appendChild(root);

    vi.resetModules();
    await import(/* @vite-ignore */ entry);
    await waitFor(
      () => {
        if (root.childElementCount === 0) {
          throw new Error('built app did not mount into #root');
        }
      },
      { timeout: 20000 },
    );
  });

  describe.skipIf(!STRICT_SUBPATH)('strict subpath mode (STRICT_SUBPATH=1)', () => {
    it('uses no absolute-root asset URLs in the built index.html', () => {
      for (const { ref } of assetRefs(builtHtml as string)) {
        expect(ref, `absolute-root asset URL "${ref}" breaks subpath hosting`).not.toMatch(/^\/(?!\/)/);
      }
    });

    it('sets a relative base in vite.config.ts', () => {
      const config = readRel('frontend/vite.config.ts');
      expect(config).not.toBeNull();
      expect(config, 'vite.config.ts must set base: "./" for subpath hosting').toMatch(
        /base\s*:\s*['"]\.\/?['"]/,
      );
    });
  });
});

describe('static-host security headers (_headers)', () => {
  it(
    HEADER_FILE
      ? `_headers found at ${HEADER_FILE}: verifying content`
      : '_headers not found: skipped (Netlify/Cloudflare Pages convention; GitHub Pages needs a CSP <meta> instead)',
    () => {
      if (!headersContent) return; // absence is a skip, not a failure
      expect(headersContent).toContain('Content-Security-Policy');
      expect(headersContent).toContain('X-Content-Type-Options');
    },
  );
});

describe('deployment readiness report', () => {
  it('prints the deployment checklist (informational, always passes)', () => {
    const lines: string[] = [];
    lines.push('');
    lines.push('======== deployment readiness ========');
    lines.push(`build artifact      : ${builtHtml ? 'frontend/dist present' : 'NOT BUILT — run `pnpm build` in frontend/'}`);
    if (builtHtml) {
      const refs = assetRefs(builtHtml as string);
      const absoluteRoot = refs.filter((r) => /^\/(?!\/)/.test(r.ref)).length;
      const cspMeta = /http-equiv=["']Content-Security-Policy["']/i.test(builtHtml as string);
      lines.push(`asset urls          : ${absoluteRoot > 0 ? `${absoluteRoot} absolute-root (breaks subpath hosting; set base "./" in vite.config.ts)` : 'all relative — subpath-safe'}`);
      lines.push(`csp <meta>          : ${cspMeta ? 'present in built HTML' : 'absent — recommended for GitHub Pages'}`);
    }
    const config = readRel('frontend/vite.config.ts');
    const baseMatch = config?.match(/base\s*:\s*(['"])([^'"]*)\1/);
    lines.push(
      `vite base           : ${config === null ? 'no vite.config.ts' : baseMatch ? `"${baseMatch[2]}"${baseMatch[2] === '/' ? ' (domain-root only)' : ''}` : 'not set (defaults to "/", domain-root only)'}`,
    );
    lines.push(
      `headers file        : ${HEADER_FILE ? `${HEADER_FILE} (${/Content-Security-Policy/.test(headersContent as string) ? 'has CSP' : 'MISSING CSP'})` : 'none (Netlify/CF convention; GH Pages needs a CSP <meta>)'}`,
    );
    lines.push(
      `legacy root index   : ${existsSync(resolve(ROOT, 'index.html')) ? 'present (vanilla app; production serves frontend/dist)' : 'absent'}`,
    );
    lines.push(
      `strict subpath gate : ${STRICT_SUBPATH ? 'ENABLED (STRICT_SUBPATH=1)' : 'disabled — run STRICT_SUBPATH=1 npm run test:deploy before a subpath deploy'}`,
    );
    lines.push('======================================');
    console.log(lines.join('\n'));

    // Informational by design; hard gates live in the suites above.
    expect(lines.length).toBeGreaterThan(0);
  });
});
