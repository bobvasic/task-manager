# Automated tests for the task manager

Test suite built by the **test-agent** for the mission *"Add React JS, Tailwind and
shadcn/ui, and improve the graphics of the website"*.

## What is covered

| Suite | File | What it verifies |
| --- | --- | --- |
| Harness sanity | `tests/environment.test.ts` | jsdom, jest-dom matchers, storage isolation, user-event, polyfills. Always runs. |
| Domain unit tests | `tests/unit/selectors.test.ts` | `frontend/src/lib/selectors.ts` — `sortTasks` (all five sort keys incl. tie-breaks), `getVisibleTasks` (filter + search + sort), `countTasks`. |
| Repository unit tests | `tests/unit/repository.test.ts` | `frontend/src/lib/tasks.ts` — `localTaskRepository` CRUD, persistence key `task-manager.tasks.v1`, corrupt-data recovery, `completedAt` stamping, `removeCompleted`. |
| Formatting unit tests | `tests/unit/format.test.ts` | `frontend/src/lib/format.ts` — due-date statuses, relative labels, greetings, progress line. |
| Constants unit tests | `tests/unit/priority.test.ts` | `frontend/src/lib/types.ts` + `priority.ts` — priorities, filters, sort keys, Tailwind priority styling metadata. |
| Integration tests | `tests/integration/app.test.tsx` | Every critical flow through the real UI: shell + empty state, add (with title validation), edit (pre-filled), delete (with confirm + cancel), toggle complete, filter tabs with counts, search, all sorts, clear completed (incl. disabled state), localStorage persistence across a reload, dialog cancel/close, priority badge, progress ring. |
| Mission acceptance | `tests/mission/adoption.test.tsx` | React + Tailwind + shadcn/ui actually adopted: runtime deps, Vite, Tailwind package/CSS, `components.json` + generated `ui/` components, Vite `index.html` with `#root`, rendered Tailwind utilities, gradient/glow decorations, shadcn-style rounded buttons, SVG iconography, working dialog, dark-mode toggle. |

Coverage report (v8): `npm run test:coverage` — ~94% statement coverage on
`frontend/src` when the app is present (verified against the frontend-agent branch).

## How to run

```bash
# 1. Install the test harness (npm, repo root)
npm install

# 2. Install the frontend app (pnpm, its own project)
cd frontend && pnpm install && cd ..

# 3. Run the suites
npm test           # vitest run
npm run test:watch # watch mode
npm run test:coverage
npm run test:ci    # CI: coverage + default reporter
```

The suites render the **real Vite entry** (`frontend/src/main.tsx`) into a
`#root` element, exactly like the browser — providers (`ThemeProvider`,
`StrictMode`) and styles are composed by the app itself. Rendering goes through
the app's own React copies (aliased in `vitest.config.ts`), so there is never a
duplicate-React problem. Queries/assertions use the renderer-agnostic
`@testing-library/dom` + `@testing-library/jest-dom` + `@testing-library/user-event`.

### Running while agents work in parallel

This branch may exist before the frontend lands. The app-dependent suites
detect the Vite entry and **skip with a descriptive reason** until it exists;
they activate automatically once the frontend-agent branch is merged. The
harness itself (environment tests) is always green.

## Contract with the frontend agent

The tests are behavior-driven; the frontend satisfies them as long as:

1. **Structure** — Vite entry in `frontend/index.html`
   (`<script type="module" src="/src/main.tsx">`), app mounted into `#root`,
   dependencies installed in `frontend/node_modules` (pnpm).
2. **Task list** — `<ul aria-label="Task list">`, one `<li>` per task; when the
   list is empty (and not loading) an empty state with the exact text
   `No tasks yet` is rendered instead.
3. **Accessible names** — filter tabs have role `tab` with names
   `All`/`Active`/`Completed` (each showing its count) and expose selection via
   `aria-selected="true"` or `data-state="active"`; search box has accessible
   name `Search tasks`; sort control is a combobox named `Sort tasks` with
   options `Newest first`, `Oldest first`, `Due date`, `Priority`, `Title A–Z`;
   buttons: `New task`, `Add task`, `Save changes`, `Cancel`, `Clear completed`,
   `Add your first task`; each task row has one checkbox
   (`aria-label` `Mark "…" as completed`), an `Edit "…"` button and a
   `Delete "…"` button; the dialog heading is `New task` / `Edit task`, its
   close button is named `Close`, the delete confirmation is an `alertdialog`
   titled `Delete task?` with a `Delete` action.
4. **Validation** — submitting an empty title keeps the dialog open and shows
   `Title is required.` (as an alert).
5. **Footer** — `${n} task(s)` with ` · ${m} active` when `m > 0`.
6. **Persistence** — tasks are stored under the localStorage key
   `task-manager.tasks.v1` and survive a reload.
7. **Sort semantics** — see `tests/unit/selectors.test.ts`; the app's
   `sortTasks`/`getVisibleTasks`/`countTasks` implement them.
8. **Graphics** — the rendered app uses Tailwind utility classes, shadcn-style
   rounded buttons, SVG iconography, gradient/glow decorations, a line-through
   style on completed task titles, a per-priority accent color on the priority
   badge, a progress bar + ring, and a working dark-mode toggle.

## Notes for maintainers

- `tests/setup.ts` installs a Map-backed `localStorage` when the environment
  provides none (Node >= 22 shadows jsdom's with an experimental, flag-gated
  global), resets Radix's inline `body` styles between tests, and polyfills
  `matchMedia`/`ResizeObserver`/`PointerEvent`/`scrollIntoView`.
- `tests/helpers/app-loader.ts` resets the Vitest module registry before each
  render so the Vite entry re-executes its bootstrap (React 19 concurrent roots
  mount asynchronously; the loader waits for the tree to appear).
- user-event runs with `pointerEventsCheck: 0` (see `tests/helpers/ui.ts`):
  jsdom has no real layout, and Radix temporarily freezes `<body>` with
  `pointer-events: none` during entrance animations.
- Do not assert task titles with document-wide `getByText` after actions that
  fire toasts — sonner repeats the title in the toast description; assert
  inside the task list instead.
