# Security Notes — Task Manager ("commit, push, and deploy everything")

Prepared by: security-agent
Mission: commit, push, and deploy all accumulated work. This file records the
security review of the full attack surface being deployed, the fixes applied
in this worktree, and the security acceptance criteria the rest of the swarm
must meet before/after deployment.

---

## 1. What is being deployed

After the swarm merges its branches, the repo will contain:

| Component | Location | Owner |
| --- | --- | --- |
| Vanilla single-page app | `index.html` (+ `styles.css`, `app.js`) | frontend-agent |
| React + Tailwind + shadcn/ui app | `frontend/` (Vite build → `frontend/dist`) | frontend-agent |
| Validated, persisted task data layer | `src/lib/tasks/` | backend-agent |
| Test suites (jsdom / vitest) | `tests/`, `frontend` tests | test-agent |
| Security hardening + this document | `_headers`, `frontend/public/_headers`, `.gitignore`, `SECURITY_NOTES.md` | security-agent |

The app remains **client-only**: no backend service, no network calls, no
authentication, no third-party services. All task data (title, notes, due
date, priority) is user-entered text persisted in the browser
(`localStorage`), and the deployment is **static hosting**.

## 2. Attack surface / threat model

| Threat | Relevance | Primary defense |
| --- | --- | --- |
| Stored DOM XSS from task text rendered into the page | **High** — the only realistic code-execution path | CSP (applied, §4); JSX/text-node rendering only; never `innerHTML`/`dangerouslySetInnerHTML` with user data (§5) |
| Poisoned `localStorage` (malformed/hostile records at startup) | Medium | Schema-validate every record on load — `normalizePersistedTask` already exists in `src/lib/tasks/validation.ts` and must be wired into the frontend repository (§3 F2) |
| CSP silently breaking the app after deploy (blocked inline script) | Medium | CSP hash allow-list for the theme bootstrap (§3 F1, §4) |
| Missing host security headers / clickjacking / MIME sniffing | Low–Medium | `_headers` + `frontend/public/_headers` (applied, §4); meta CSP fallback where `_headers` is ignored |
| Secrets committed to git or embedded in the client bundle | Low today (app needs none) | Root `.gitignore` (applied, §4); full-history scan (clean, §3 F5) |
| Supply chain (React, Tailwind, shadcn, Radix) | Medium | Lockfile committed (verified); `pnpm audit` before release (§5) |
| Broken deployment (referenced assets missing from repo) | Deploy-blocking | See §3 F3 — owned by frontend-agent |

## 3. Audit findings (current state of every branch)

### F1 — React `frontend/index.html` has an inline theme-bootstrap `<script>` (fixed here)

The production CSP from earlier security reviews used `script-src 'self'`
with no inline allowance. `frontend/index.html` contains an inline script
that reads the stored theme before React mounts. Under that CSP the script
would be **blocked in production** — the app still works but theme flashes
and every page load logs a CSP violation.

**Disposition:** the CSP in `frontend/public/_headers` now allows exactly
that one inline script by its `sha256` hash
(`sha256-TqUgIHIuh4kuk5QaQJ0H2KQKk+OGcrv3FqcEiJoMjBY=`, computed over the
exact bytes of the committed snippet). `'unsafe-inline'` is **not** added to
`script-src`. If the frontend-agent edits that snippet, the hash must be
recomputed (command in the `_headers` comment, §4.3).

### F2 — React frontend repository loads `localStorage` without per-record validation (open — frontend/backend integration)

`frontend/src/lib/tasks.ts` `loadTasks()` does
`Array.isArray(parsed) ? (parsed as Task[]) : []` — a blind cast. A record
edited in DevTools (or left over from an older shape) becomes a "Task"
without any field/type checks. React's JSX escaping still prevents XSS, but
malformed records can break rendering and hostile objects (`__proto__`
keys, giant strings) are trusted unchecked.

The backend-agent already built the fix: `src/lib/tasks/validation.ts`
exports `normalizePersistedTask(value: unknown): Task | null`, which keeps
only known fields with correct types/limits and drops unusable records. It
is the right primitive and it is currently **unused by the frontend**.

**Disposition (acceptance item, §5.1):** the React repository must validate
on load with `normalizePersistedTask` (or an equivalent schema check), and
form handlers must re-enforce the title/notes/due/priority constraints
(`maxlength`/`required` markup attributes are advisory).

### F3 — Root `index.html` references `styles.css` and `app.js`, which are not in the repo (deploy-blocking, owned by frontend-agent)

No branch in the repo contains `styles.css` or `app.js`. Deployed as-is, the
root page is unstyled and inert. The meta CSP added here already
accommodates them (`script-src 'self'; style-src 'self'`), so no CSP change
is needed when they land — but they must land before the root page ships.
The frontend-agent owns these files; §5.2 states the security contract they
must satisfy.

### F4 — No deployment/CI configuration exists anywhere in history (documented, §6)

Nothing defines where or how the site deploys (`netlify.toml`,
`vercel.json`, GitHub Actions workflows: none present). Security
implications and the per-host header matrix are in §6. `_headers` is honored
by Netlify and Cloudflare Pages but **ignored by GitHub Pages**, where the
meta CSP is the only enforcement — that is why the meta CSP was added to
`index.html` and why `frontend/index.html` needs the equivalent tag (§6.2).

### F5 — No secrets guard at the repo root (fixed here)

Nothing prevented a stray `.env` or key file from being committed at the
repo root. A `.gitignore` secrets guard is added (§4.2).

Verification: a full-history scan (`git log --all -p`) for
`api_key|secret|token|password|private_key|BEGIN … PRIVATE KEY|ghp_…|AKIA…`
found **zero real credentials** — only false positives in package names
(`@radix-ui/react-password-toggle-field`), lockfile tokens (`js-tokens`,
`css-tokenizer`) and documentation text. Re-run before release (command in
§6.3).

### F6 — Supply chain (verified, ongoing)

`frontend/pnpm-lock.yaml` is committed, so the React build is reproducible
and pinned. shadcn/ui components are vendored into `frontend/src/components`
— they are first-party code afterwards and must be re-reviewed on upgrade;
`pnpm audit` will not patch them. Run `pnpm audit` in `frontend/` before
release and pin exact versions (§5.5).

### F7 — Root `index.html` had no CSP and no Referrer-Policy (fixed here)

Same gap closed for the React app at the header level (§4.3) and documented
for its meta fallback (§6.2).

### Verified good

- `src/lib/tasks/validation.ts` — structural, `unknown`-safe checks, no
  `any` casts; ISO date round-trip validation rejects `2026-02-30`;
  priority whitelist; `normalizePersistedTask` drops invalid records.
- `src/lib/tasks/storage.ts` — every storage read/write wrapped in
  try/catch; unreadable payloads degrade to an empty list; in-memory
  fallback when `localStorage` is blocked; versioned key.
- React sources contain **zero** uses of `dangerouslySetInnerHTML`,
  `innerHTML`, `insertAdjacentHTML`, `document.write`, `eval`, or
  `new Function` (grepped); task text renders through JSX text nodes.
- No `target="_blank"` links exist; if any are added they must carry
  `rel="noopener noreferrer"`.

## 4. Fixes applied in this worktree

### 4.1 `index.html` (root) — meta CSP + Referrer-Policy

`<meta http-equiv="Content-Security-Policy">` with
`default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'
data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri
'none'` plus `<meta name="referrer" content="no-referrer">`.

This is the enforcement point on hosts that ignore `_headers` (GitHub
Pages). `frame-ancestors` and `form-action` are omitted because `<meta>` CSP
cannot express them; they live in `_headers` for hosts that support it. The
policy assumes the page stays self-contained — no inline script/style, no
event-handler attributes, no inline `style=""` attributes (the current
markup satisfies this).

### 4.2 `.gitignore` (root) — secrets guard

Ignores `.env` / `.env.*` (except `.env.example`), private-key/certificate
files (`*.pem`, `*.key`, `*.p12`, `*.pfx`, `*.jks`, `id_rsa*`), plus
root-level build output (`node_modules/`, `dist/`, `build/`, `coverage/`).
Kept minimal; the React scaffold has its own `frontend/.gitignore` — merge,
don't duplicate.

### 4.3 `_headers` (root) and `frontend/public/_headers` (new)

Production security headers for Netlify/Cloudflare Pages:

- **Root `_headers`** (vanilla SPA publish dir): CSP superset of the meta
  tag plus `form-action 'none'`, `frame-ancestors 'none'`,
  `upgrade-insecure-requests`; `X-Content-Type-Options: nosniff`,
  `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`,
  `Permissions-Policy` denying camera/microphone/geolocation/payment/usb,
  `Cross-Origin-Opener-Policy: same-origin`, HSTS, and
  `Cache-Control: public, max-age=0, must-revalidate` on `/index.html` so
  CSP updates roll out immediately.
- **`frontend/public/_headers`** (copied verbatim into `frontend/dist` by
  Vite): same set, with `script-src 'self' 'sha256-TqUgIHIuh4kuk5QaQJ0H2KQKk+OGcrv3FqcEiJoMjBY='`
  for the theme bootstrap (F1) and `style-src 'self' 'unsafe-inline'` as
  insurance for UI-primitive style injection (never on scripts). HSTS stays
  commented until the site is confirmed served over HTTPS on a real domain.

Recompute the inline-script hash after any edit:

```sh
sed -n '/<script>/,/<\/script>/p' frontend/index.html | sed '1d;$d' \
  | openssl dgst -sha256 -binary | openssl base64
```

## 5. Security acceptance checklist for the rest of the swarm

1. **Storage validation (F2):** wire `normalizePersistedTask` from
   `src/lib/tasks/validation.ts` into the React repository's `loadTasks()`
   (drop invalid records), and re-enforce title (required, ≤200), notes
   (≤2000), due (valid calendar date), priority (`low|medium|high`) in form
   submit handlers. Keep `QuotaExceededError` handling on save.
2. **Vanilla SPA assets (F3):** `styles.css` / `app.js` must be committed
   before the root page deploys. Contract: render task text only via
   `textContent`/text nodes (never `innerHTML`), add listeners with
   `addEventListener` (no inline handlers/styles — CSP blocks them),
   validate `localStorage` on load, enforce the markup caps in JS (the form
   is `novalidate`).
3. **Safe rendering everywhere:** zero `dangerouslySetInnerHTML` /
   `innerHTML` with user or storage data; any future external link gets
   `rel="noopener noreferrer"`.
4. **Secrets:** none are needed. Anything prefixed `VITE_` ships in the
   client bundle and is public by definition — never real credentials
   there; keep any future keys server-side/CI-only.
5. **Supply chain:** keep the lockfile committed and pinned; run
   `pnpm audit` (and non-breaking `pnpm audit fix`) in `frontend/` before
   release; review vendored shadcn components on upgrade.
6. **CSP sync:** if analytics, fonts, or an API are added, update both
   `_headers` files and the meta tags together; never add `'unsafe-inline'`
   to `script-src` — use per-script hashes.
7. **Build hygiene:** production sourcemaps off unless debugging requires
   them; keep Vite on its localhost binding in dev.

## 6. Deployment security runbook

### 6.1 Host matrix

| Host | `_headers` honored? | Enforcement |
| --- | --- | --- |
| Netlify / Cloudflare Pages | Yes | `_headers` (root) and `frontend/public/_headers` (React dist) |
| GitHub Pages | **No** | Meta CSP in `index.html` (applied); add the equivalent tag to `frontend/index.html` (§6.2) |
| Any other host | Depends | Meta CSP + host-provided headers |

### 6.2 Meta tag for `frontend/index.html` (frontend-agent to apply)

If the React app deploys to GitHub Pages (or any host without `_headers`
support), add before the inline theme script — the hash keeps that script
working:

```html
<meta
  http-equiv="Content-Security-Policy"
  content="default-src 'self'; script-src 'self' 'sha256-TqUgIHIuh4kuk5QaQJ0H2KQKk+OGcrv3FqcEiJoMjBY='; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'"
/>
```

`frame-ancestors`, `form-action`, `X-Frame-Options`, HSTS and the
`Permissions-Policy` cannot be set from a `<meta>` tag — accept the gap on
GitHub Pages or move to a host that reads `_headers`.

### 6.3 Post-deploy verification (CI or manual)

```sh
# Headers (Netlify/Cloudflare):
curl -sI https://YOUR-DOMAIN/ | grep -iE 'content-security|x-frame|strict-transport|x-content-type'
# CSP violations in the browser console must be zero (no "Refused to ..." lines).
# Secrets re-scan before tagging the release:
git log --all -p | grep -nEi '(api[_-]?key|secret|token|password|passwd|private[_-]?key|-----BEGIN [A-Z ]*PRIVATE KEY-----|ghp_[a-z0-9]{20,}|AKIA[0-9A-Z]{16})' | grep -vE 'password-field|js-tokens|css-tokenizer'
# Supply chain:
cd frontend && pnpm audit --audit-level=high
```

Any CSP violation reported by the browser means a policy and a feature
disagree — fix the policy (hashes, exact origins) or the feature; never
weaken the policy to `unsafe-inline` script.

## 7. Residual risks

- **`localStorage` is not a security boundary.** Any XSS (or a hostile
  extension) can read or forge task data. Validation only prevents
  *breakage and re-rendered payloads*; never store sensitive data there.
  If that ever changes, move to a real backend with server-side
  authorization.
- **Hosting-dependent headers.** Headers beyond the meta CSP (clickjacking,
  nosniff, HSTS) only exist on hosts that read `_headers`.
- **Hash brittleness.** If `frontend/index.html`'s theme snippet is edited
  without recomputing the hash, the theme script is blocked (graceful:
  theme flash only). Verify after the first deploy.
- **GitHub Pages ignores `_headers` entirely** — the meta CSP is the sole
  policy there.

## 8. Files touched by this agent

- `index.html` — added meta CSP + Referrer-Policy (F7, F4).
- `_headers` — new: production security headers for the root vanilla SPA.
- `frontend/public/_headers` — new: production security headers for the
  React build, including the theme-script hash (F1).
- `.gitignore` — new: secrets guard + root build-output ignores (F5).
- `SECURITY_NOTES.md` — this file.
