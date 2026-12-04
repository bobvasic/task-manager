# Security Notes — Task Manager (vanilla single-page app)

Prepared by: security-agent
Scope: security review of the task-manager SPA as tracked in this worktree
(`index.html`; the `app.js` / `styles.css` it references are not yet in the
repo and are owned by the frontend agent), plus the hardening changes
applied here.

---

## 1. Attack surface / threat model

The app is a **client-only single-page task manager**:

- No backend, no network calls, no authentication, no third-party services,
  no dependencies of any kind (no CDNs, no npm packages).
- All task data (title, notes, due date, priority) is user-entered text
  persisted in the browser (`localStorage`).
- The only inputs are the task form, the search box, the filter/sort
  controls, and whatever is already sitting in `localStorage`.

| Threat | Relevance | Primary defense |
| --- | --- | --- |
| DOM XSS from task text rendered into the page | **High** — the only realistic code-execution path | CSP blocks inline script, event-handler attributes and `javascript:` URLs (applied); render with `textContent` only (see §3) |
| Poisoned `localStorage` (malformed or hostile records loaded at startup) | Medium | Schema-validate every record on load; reject `__proto__`-style keys (see §3) |
| Secrets committed to git | Low today (app needs none), higher if a backend is added | `.gitignore` (applied); history scan (clean) |
| Missing host-level security headers / clickjacking / MIME sniffing | Low–Medium | `_headers` for Netlify/Cloudflare Pages (applied); meta CSP + `Referrer-Policy` as host-independent fallback |
| Supply chain | None today (zero dependencies) | Revisit if any dependency is introduced |

No secrets, keys, or credentials exist anywhere in tracked history. A full
`git grep` over every commit for key/token/password/private-key patterns
found only false positives in the unrelated prior React rewrite
(`js-tokens`, `css-tokenizer`, `password-field` package names).

## 2. Audit of the tracked `index.html`

Good as-is:

- No external or origin scripts, no inline JavaScript, no `eval`, no
  `innerHTML` in the markup, no event-handler attributes.
- Native `<dialog>` with `aria-labelledby`; search input has `aria-label`.
- `maxlength` caps exist (title 200, notes 2000) and `required`/`type="date"`/
  radio-whitelist inputs constrain the form fields at the markup level.

Gaps (and their disposition):

1. **No Content-Security-Policy, no Referrer-Policy** anywhere. → Fixed with
   a `<meta>` CSP and `Referrer-Policy: no-referrer` in `index.html` (§4),
   plus a fuller header-based policy in `_headers` (§4).
2. **HTML `maxlength`/`required` are advisory** — the form uses `novalidate`,
   so the JS submit handler must re-enforce every cap. `app.js` does not
   exist yet. → Contract specified in §3; the frontend agent must implement
   it.
3. **`localStorage` is expected to be parsed without validation** by the
   missing `app.js`. A record edited in DevTools can inject anything the
   renderer trusts. → Schema-validation contract in §3.
4. **No secrets guard.** If a backend/build step is ever added, a stray
   `.env` could be committed. → Fixed with `.gitignore` (§4).
5. **`app.js` / `styles.css` are not in the repo**, so the site is not
   reproducible and its runtime behavior cannot be audited today. → The
   frontend agent owns these; §3 defines the security contract they must
   meet and §7 the acceptance checks.

## 3. Security contract for the missing `app.js` (owned by the frontend agent)

These are hard requirements from the security review — they close the gaps
above and are enforced by the CSP where enforcement is possible.

### 3.1 Input validation (on submit; markup attributes alone are not enough)

- **title** — `String`, trimmed, non-empty, ≤ 200 chars.
- **notes** — `String`, ≤ 2000 chars (empty allowed).
- **due** — either empty or a valid `yyyy-mm-dd` date: regex plus a
  round-trip check (`new Date(v)` must not be `NaN` and must re-format to
  the same value) so values like `2024-02-31` are rejected.
- **priority** — whitelist of exactly `low | medium | high`.
- **id / createdAt / completedAt** — app-generated: `id` a string,
  timestamps finite numbers (or `null` for `completedAt`).

### 3.2 Safe rendering

- Task title, notes, due date and counts must reach the DOM only via
  `textContent` / `createTextNode` (or a template element whose text nodes
  are filled). **Never** `innerHTML`, `insertAdjacentHTML`,
  `document.write` or `outerHTML` with any user- or storage-derived value.
  Do not hand-escape into HTML strings either — use text nodes.
- Build task rows by cloning the existing `<template id="task-item-template">`.
- No inline event handlers and no inline `style=""` attributes anywhere in
  `index.html` — the CSP blocks both. Use `addEventListener` and classes /
  CSSOM (`el.classList`, `el.style.prop = …`).
- Dates shown to the user must be formatted from a validated `Date`
  instance (guard against `NaN`).

### 3.3 Storage hardening

- Wrap every `localStorage` read in `try/catch` and `JSON.parse` in
  `try/catch`; on failure, fall back to an empty list rather than crashing.
- Schema-validate each persisted record (fields and types from §3.1);
  silently drop or repair records that fail, and refuse keys such as
  `__proto__`, `constructor` and `prototype`.
- Write with `try/catch` and surface `QuotaExceededError` to the user
  without losing the UI state.
- Treat stored data as untrusted input at all times: validation happens
  again on load, not only on save.

## 4. Fixes applied in this worktree

### `index.html` (modified)

- Added a **Content-Security-Policy** meta tag:

  ```
  default-src 'self'; script-src 'self'; style-src 'self';
  img-src 'self' data:; font-src 'self'; connect-src 'self';
  object-src 'none'; base-uri 'none'
  ```

  `script-src 'self'` without `'unsafe-inline'` means the CSP is a backstop
  for DOM XSS: even if a renderer bug slipped `innerHTML` into `app.js`,
  injected `<script>`, `on*=` handler attributes and `javascript:` URLs
  would not execute. `data:` is allowed for `img-src` only (favicon/icon
  data URIs; an SVG loaded through `<img>` cannot run scripts). Inline SVGs
  already present in the HTML are unaffected.
- Added **`Referrer-Policy: no-referrer`** via meta tag.
- Added a comment explaining the policy constraints for maintainers.

### `_headers` (new)

Host-level security headers for Netlify/Cloudflare Pages (the file is
ignored by other hosts). It carries the **superset** of the meta policy —
`<meta>` CSP cannot express `frame-ancestors`, `form-action` or
`upgrade-insecure-requests`, so those live only here:

- `Content-Security-Policy` = meta policy + `form-action 'none';
  frame-ancestors 'none'; upgrade-insecure-requests`
  (`form-action 'none'` is safe because the task form uses
  `method="dialog"` and never navigates).
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY` (plus CSP `frame-ancestors` where honored)
- `Referrer-Policy: no-referrer`
- `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()`
- `Cross-Origin-Opener-Policy: same-origin`
- `Strict-Transport-Security: max-age=31536000; includeSubDomains`

**Keep the two CSPs in sync** — any change to one must be mirrored in the
other (except the `form-action`/`frame-ancestors`/`upgrade-insecure-requests`
directives, which are header-only).

### `.gitignore` (new)

Ignores `.env` / `.env.*` (except `.env.example`), private-key and
certificate files (`*.pem`, `*.key`, `*.p12`, `*.pfx`, `*.jks`, `id_rsa`),
build output (`node_modules/`, `dist/`, `build/`, `coverage/`) and
OS/editor noise — so credentials can never be committed by accident.

## 5. Known caveats and residual risks

- **`file://` usage.** Browsers that treat `file://` origins as opaque
  (notably Firefox) may block `styles.css`/`app.js` under this CSP. The app
  should be served over http(s) (local dev server or a static host); if
  offline file usage becomes a product requirement, revisit the policy.
- **`localStorage` is unencrypted and origin-scoped.** Anyone with DevTools
  can read/modify their own data (self-XSS), which is inherent to
  client-only apps and has no cross-user impact without a backend. Notes
  should not be treated as a place for sensitive information.
- **GitHub Pages ignores `_headers`**, so deployments there get the meta
  CSP and `Referrer-Policy` but not `frame-ancestors`, `form-action`, HSTS
  or the permissions policy. Netlify/Cloudflare Pages are the only hosts
  that apply the full set.
- **No dependency supply chain today.** If any library/CDN is introduced,
  its origin must be added to both CSPs, SRI attributes should be used for
  cross-origin resources, and this document must be updated.

## 6. Security acceptance checklist (for the frontend and test agents)

- [ ] No `innerHTML` / `insertAdjacentHTML` / `document.write` with
      user-controlled data anywhere in `app.js`.
- [ ] Submit handler re-validates every field per §3.1 (trim, caps,
      priority whitelist, valid date).
- [ ] `localStorage` reads go through schema validation and `try/catch`;
      invalid or `__proto__`-keyed records are dropped/repaired.
- [ ] `QuotaExceededError` is caught and surfaced without breaking the UI.
- [ ] No inline scripts, event-handler attributes or `style=""` attributes
      added to `index.html` (the CSP would block them).
- [ ] No new external origins introduced without updating the CSP in both
      `index.html` and `_headers`.
- [ ] No secrets/keys/tokens in the repo (verify with a `git grep` scan).
- [ ] App verified in a browser served over http(s); `file://` is known to
      be unsupported by the CSP in some browsers (§5).
