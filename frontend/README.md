# Task Manager — Frontend

React rewrite of the task manager, built with **React 19 + TypeScript + Vite +
Tailwind CSS v4 + shadcn/ui**, with a full visual overhaul (light/dark themes,
gradient accents, progress ring, toasts, micro-animations, responsive layout).

## Quick start

```bash
pnpm install
pnpm dev       # local dev server (http://localhost:5173)
pnpm build     # typecheck + production build → dist/
pnpm preview   # serve the production build locally
pnpm lint      # oxlint
```

> Node 20+ and pnpm are required. `npm`/`yarn` work too (pnpm is used in CI).

## Stack

| Concern            | Choice                                        |
| ------------------ | --------------------------------------------- |
| Framework          | React 19 (function components + hooks)        |
| Language           | TypeScript 7 (strict, `verbatimModuleSyntax`) |
| Build              | Vite 8 + `@vitejs/plugin-react`               |
| Styling            | Tailwind CSS v4 (CSS-first config)            |
| Components         | shadcn/ui (Radix primitives, nova preset)     |
| Icons              | lucide-react                                  |
| Toasts             | sonner                                        |
| Animations         | tw-animate-css (respects `prefers-reduced-motion`) |
| Font               | Geist Variable (bundled via fontsource)       |

## Structure

```
frontend/
├── components.json            # shadcn/ui registry config
├── vite.config.ts             # React + Tailwind plugins, @/ alias
├── index.html                 # app shell + pre-hydration theme script
└── src/
    ├── main.tsx               # entry: ThemeProvider + App
    ├── App.tsx                # composition, app-level state + toasts
    ├── index.css              # shadcn theme tokens, base styles, a11y rules
    ├── components/
    │   ├── ui/                # shadcn/ui primitives (button, dialog, …)
    │   ├── theme-provider.tsx # light/dark/system theme (localStorage)
    │   ├── theme-toggle.tsx   # header sun/moon toggle
    │   ├── progress-ring.tsx  # SVG completion ring (hero card)
    │   ├── empty-state.tsx    # illustrated empty states per filter/search
    │   ├── toolbar.tsx        # filter tabs, search, sort, clear completed
    │   ├── task-list.tsx      # list + loading skeletons
    │   ├── task-item.tsx      # task card (checkbox, priority, due, actions)
    │   ├── task-dialog.tsx    # create/edit dialog with validation
    │   ├── delete-task-dialog.tsx # destructive-action confirmation
    │   └── priority-label.tsx # priority dot + label
    ├── hooks/
    │   ├── use-tasks.ts       # task state + CRUD over a repository
    │   ├── theme-context.ts   # shared theme context + types
    │   └── use-theme.ts       # theme hook
    └── lib/
        ├── types.ts           # Task, Priority, Filter, SortKey…
        ├── tasks.ts           # TaskRepository interface + localStorage impl
        ├── selectors.ts       # pure filter/search/sort logic (unit-testable)
        ├── format.ts          # date/plural formatting helpers (unit-testable)
        └── priority.ts        # priority metadata (labels, colors, weights)
```

## Data layer & backend integration (for the backend agent)

All persistence goes through the `TaskRepository` interface in
`src/lib/tasks.ts`. The app currently ships `localTaskRepository`
(localStorage, key `task-manager.tasks.v1`) so it runs fully offline with
feature parity to the original vanilla app.

To plug in the backend, implement `TaskRepository` with an HTTP client and
pass it to `useTasks(repository)` in `App.tsx` — **no component changes are
needed**. The repository is intentionally async to make that swap seamless.

Suggested REST contract (match it or adapt the HTTP repository accordingly):

| Method   | Path                     | Body / result                            |
| -------- | ------------------------ | ---------------------------------------- |
| `GET`    | `/api/tasks`             | `Task[]` (sorted client-side)            |
| `POST`   | `/api/tasks`             | `TaskInput` → `Task`                     |
| `PATCH`  | `/api/tasks/:id`         | `TaskPatch` (partial fields) → `Task`    |
| `DELETE` | `/api/tasks/:id`         | `204`                                    |
| `DELETE` | `/api/tasks/completed`   | `Task[]` (the remaining tasks)           |

`Task` shape (see `src/lib/types.ts`):

```ts
{
  id: string
  title: string          // trimmed, ≤ 200 chars
  notes: string          // trimmed, ≤ 2000 chars
  due: string | null     // "yyyy-mm-dd" local date
  priority: "low" | "medium" | "high"
  completed: boolean
  createdAt: number      // epoch ms
  completedAt: number | null
}
```

### Deployment note

**Live site: https://task-manager-8dk.pages.dev** (Cloudflare Pages,
project `task-manager`, direct-upload deploy of `frontend/dist`).

Deploy from a machine with Cloudflare credentials (config lives in
`wrangler.jsonc`):

```bash
pnpm build
pnpm exec wrangler pages deploy --branch main
```

CI/CD: `.github/workflows/deploy-frontend.yml` builds + lints on every
push/PR touching `frontend/`, and automatically deploys to Cloudflare Pages
on pushes to `main` (secrets: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`).

The repository root `index.html` is the legacy vanilla app. Production serves
this React app instead; the Vite build uses a relative base (`./`), so the
bundle also works under any sub-path or preview domain, and the backend can
serve `frontend/dist` with an SPA fallback to `index.html` if preferred.
`vite preview` serves the build for local verification.

## Notes for the other agents

- **Test agent** — `src/lib/selectors.ts` and `src/lib/format.ts` are pure
  functions designed for unit testing. No test framework is installed here;
  add Vitest (or equivalent) as you see fit.
- **Security agent** — data is currently only in localStorage. Client-side
  validation (maxlength, required title) is present, but server validation
  belongs to the backend. The FOUC-prevention script in `index.html` is
  deliberately try/catch-wrapped.
- **Adding shadcn components** — `pnpm dlx shadcn@latest add <component>`.
  This CLI version uses `-b radix` as the primitive base and the `nova`
  preset; config lives in `components.json`.
