# Security Notes — Task Manager (React + Tailwind + shadcn/ui rewrite)

Prepared by: security-agent
Scope: security review of the current app and the planned React/Tailwind/shadcn
rewrite, plus the hardening changes applied in this worktree.

---

## 1. Attack surface

The app is a **client-only single-page task manager**:

- No backend, no network calls, no authentication, no third-party services.
- All task data (title, notes, due date, priority) is user-entered text persisted
  in the browser (`localStorage`).
- Current tracked code is a single `index.html` (the `app.js`/`styles.css` it
  references are not in the repo and will be replaced by the rewrite).

That makes the threat model simple but not empty:

| Threat | Relevance | Primary defense |
| --- | --- | --- |
| Stored XSS (task text rendered into the DOM) | **High** — the only realistic code-execution path | React's automatic escaping; never `dangerouslySetInnerHTML`/`innerHTML` with user data |
| Poisoned `localStorage` (malformed/hostile objects loaded at startup) | Medium | Schema-validate every record before trusting it |
| Third-party supply chain (React, Tailwind, shadcn, build tooling) | Medium | Lockfile committed, `npm audit`, review shadcn's vendored components |
| Secrets leaked into the client bundle | Low today (app needs none), higher if a backend is added | `.gitignore` (applied), never `VITE_`-prefix real secrets |
| Header/clickjacking/MIME misconfig on the host | Low–Medium | `public/_headers` (applied) |
| Dev-server exposure (`vite --host 0.0.0.0`) | Low | Keep localhost binding |

## 2. Audit findings (current `index.html`)

Good as-is:

- No external/origin scripts or CDNs; no inline JavaScript; no `eval`, no
  `innerHTML` in the markup — nothing that needs SRI or a nonce today.
- `maxlength` caps exist on title (200) and notes (2000); `required` on title;
  search input has `aria-label`; dialog is a native `<dialog>` with
  `aria-labelledby`.
- No secrets, API keys, or credentials anywhere in tracked history
  (scanned `git grep` for key/token/password patterns — only false positives).

Gaps:

1. **No Content-Security-Policy** and no host-level security headers
   (`X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`,
   `X-Frame-Options`). → Fixed with `public/_headers` (see §4).
2. **HTML `maxlength` is advisory only.** The rewrite must re-enforce the caps
   in the submit handler and on load (see §5.2).
3. **`localStorage` is loaded unvalidated** (presumably `JSON.parse` in the
   missing `app.js`). A record edited in DevTools can inject anything the
   renderer trusts. → Schema validation required (see §5.3).
4. **No secrets guard.** A `.env` committed by accident would ship in git. →
   Fixed with `.gitignore` (see §4).
5. **`styles.css` / `app.js` missing from the repo** — the current site is
   unreproducible; the rewrite resolves this, but every dependency must be
   committed or locked (see §5.4).

## 3. Notes on the planned stack (React + Tailwind + shadcn/ui)

- **React escapes text by default.** Rendering task titles/notes through JSX
  (`{task.title}`) is XSS-safe. The single dangerous API is
  `dangerouslySetInnerHTML` (and `document.write`/`insertAdjacentHTML`) —
  ban them for user-controlled content.
- **Tailwind** is a build-time CSS file: no CSP impact beyond `style-src`.
- **shadcn/ui components are copied (vendored) into your repo** — they are
  first-party code afterwards. `npm audit`/Renovate will not patch them for
  you; re-check upstream before updating and review anything you copy in.
  Radix primitives (dialogs, selects) manage focus and clickjacking-style
  interactions; keep them and avoid hand-rolled overlays.
- **CSP compatibility:** Radix sets positioning via CSSOM (`element.style`),
  which CSP does not block; `'unsafe-inline'` in `style-src` is kept only as
  insurance against dynamic `<style>` injection by libs. It must **not** be
  added to `script-src`. Vite's dev-mode react-refresh preamble is an inline
  script, so the production CSP in `_headers` intentionally does not apply to
  `npm run dev` — do not copy it into a `<meta>` tag while developing.

## 4. Fixes applied in this worktree

### `public/_headers` (new)
Production security headers for Netlify/Cloudflare Pages (Vite copies
`public/` into `dist/` verbatim):

- `Content-Security-Policy` — `default-src 'self'; script-src 'self'`;
  `style-src 'self' 'unsafe-inline'`; `img-src 'self' data:`; `connect-src
  'self'`; `object-src 'none'`; `base-uri 'none'`; `form-action 'self'`;
  `frame-ancestors 'none'`; `upgrade-insecure-requests`. No scripts except
  same-origin, no framing, no plugin objects.
- `X-Content-Type-Options: nosniff`, `Referrer-Policy:
  strict-origin-when-cross-origin`, `X-Frame-Options: DENY`,
  `Cross-Origin-Opener-Policy: same-origin`, and a `Permissions-Policy`
  denying camera/microphone/geolocation/payment/usb (a task app needs none).
- `Cache-Control: public, max-age=0, must-revalidate` for `/index.html` so
  CSP updates roll out immediately (assets stay long-cacheable).
- HSTS is included as a commented example — enable once the site is served
  over HTTPS on a real domain.

### `.gitignore` (new)
Minimal, secrets-only guard: `.env`, `.env.*` (with `!.env.example`). Kept
tiny so it merges cleanly with the JS scaffold's own ignore file
(`node_modules`, `dist`, logs, editor files).

## 5. Security acceptance checklist for the React rewrite

The frontend implementation should satisfy these before merge; items 5.2 and
5.3 are the ones that actually stop XSS and storage poisoning.

1. **Escaping:** all task text renders through JSX text nodes; zero uses of
   `dangerouslySetInnerHTML`, `innerHTML`, `insertAdjacentHTML`, or
   `document.write`. Add `rel="noopener noreferrer"` (and `target="_blank"` if
   used) to any future external links.
2. **Input validation at the form level:** title required + ≤200 chars, notes
   ≤2000, due date must parse (`Date.parse`), priority must be one of
   `low|medium|high` (reject anything else), and whitespace-only titles are
   rejected. HTML `maxlength`/`required` mirror these but are not the
   enforcement.
3. **Validate on load (the important one):** wrap `localStorage` reads in
   try/catch and run every record through a normalizer that keeps only
   known fields with correct types/limits, drops anything invalid, and caps
   total storage (e.g. keep the newest 500 tasks). Example:

   ```js
   const PRIORITIES = new Set(['low', 'medium', 'high']);
   function normalizeTask(raw) {
     if (typeof raw !== 'object' || raw === null) return null;
     const title = String(raw.title ?? '').slice(0, 200).trim();
     const notes = String(raw.notes ?? '').slice(0, 2000);
     if (!title) return null;                       // drop unrenderable records
     const due = typeof raw.due === 'string' && !Number.isNaN(Date.parse(raw.due))
       ? raw.due : null;
     return {
       id: typeof raw.id === 'string' ? raw.id.slice(0, 64) : crypto.randomUUID(),
       title, notes, due,
       priority: PRIORITIES.has(raw.priority) ? raw.priority : 'medium',
       done: raw.done === true,
       createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
     };
   }
   ```
   Also handle `QuotaExceededError` when persisting (trim oldest tasks and
   retry once, or show an error) so storage failure cannot corrupt state.
4. **Supply chain:** commit `package-lock.json` (or pnpm/yarn equivalent),
   pin exact versions, run `npm audit` (and `npm audit fix` for
   non-breaking fixes) before merge, and prefer shadcn's official CLI over
   hand-copied component code.
5. **Secrets:** this app needs none. If a backend arrives later, keys live
   server-side/CI only; anything prefixed `VITE_` is public — never put real
   credentials there. `.env*` is already gitignored.
6. **Dev/build:** keep Vite on its default localhost binding (`vite --host
   0.0.0.0` only on trusted networks, never on shared/CI hosts);
   `sourcemap: false` in the production build unless debugging requires it.
7. **Keep the CSP in sync:** if Google Fonts, analytics, or an API are added,
   update `public/_headers` accordingly (fonts → `font-src`, analytics →
   `script-src`/`connect-src` with the exact origins). Never add
   `'unsafe-inline'` to `script-src`; prefer per-script sha256 hashes.

## 6. Residual risks

- **`localStorage` is not a security boundary.** Any XSS (or a hostile
  extension/DevTools) can read or forge task data; the schema validation in
  §5.3 only prevents *breakage and injected payloads from being re-rendered*,
  it does not protect the data itself. Never store anything sensitive there;
  if that ever becomes a requirement, move to a backend with server-side
  authorization.
- **Hosting-dependent headers.** `_headers` is honored by Netlify and
  Cloudflare Pages; GitHub Pages ignores it (fallback: CSP via `<meta>` in
  `index.html` — and note a `<meta>` CSP cannot set frame-ancestors,
  X-Frame-Options, or the other host headers). Verify the headers in the
  browser after the first deployment (`curl -sI` or the Network tab).
- **Trusted Types / nonce-based CSP** are deliberately not enforced — they
  add friction that a no-backend SPA doesn't pay for yet. Revisit if the app
  grows third-party scripts.

## 7. Files touched by this agent

- `public/_headers` — new (production CSP + security headers).
- `.gitignore` — new (secrets guard; merge with scaffold's ignore rules).
- `SECURITY_NOTES.md` — this file.
