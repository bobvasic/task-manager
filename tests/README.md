# Test suite for the task-manager SPA

Automated tests (unit + integration) for the single-page task manager, written
by the test agent. Stack: Node's built-in test runner (`node --test`) + jsdom.
No bundler, no global test state, no app internals imported — the integration
suite is a black-box, UI-level executable spec driven through the real DOM and
localStorage.

## Running

```sh
npm install
npm test              # everything (unit + integration)
npm run test:unit     # static HTML contract only
npm run test:integration
npm run test:watch
```

All commands exit 0 today. The integration tests automatically skip (with a
clear per-test message) while `app.js` is absent, so the suite stays runnable
during parallel work; they activate the moment the frontend merges `app.js`.

To point the suite at a specific app script (used to self-check the harness):

```sh
APP_UNDER_TEST=path/to/app.js npm test
```

## What is covered

**Unit (`tests/unit/markup.test.js`)** — the static contract of `index.html`:
required ids exist exactly once, dialog/form attributes (`method="dialog"`,
`novalidate`, `aria-labelledby`), tab roles and `data-filter` values, sort
options, input constraints (`required`, `maxlength`), priority radio defaults,
template fields/actions, and the initial empty-state/summary copy.

**Integration (`tests/integration/*.test.js`)** — the critical user paths:

- `dialog.test.js` — open/close/cancel, required-title validation (empty and
  whitespace-only), trim-on-save, add with notes/due/priority, form reset,
  edit prefill/retitle/save/cancel, in-place update without duplicates.
- `tasks.test.js` — empty state, rendering, toggle complete/uncomplete,
  delete, clear completed, tab counts, footer summary pluralization, date
  subtitle, default newest-first ordering.
- `filter-search-sort.test.js` — status filters (aria + visibility), title and
  notes search (case-insensitive), search×filter interplay, all four sort
  orders including due-date tasks-without-due-last behavior.
- `persistence.test.js` — full page-reload survival of tasks, completed state,
  edits, deletions and cleared-completed, plus a check that data really lands
  in localStorage.

## Contract conventions the suite relies on

These are the only non-negotiable expectations; everything else is the
frontend's call:

1. **Boot**: the app is a classic script (no ES modules) that initializes on
   DOM load and renders into the elements `index.html` already provides.
2. **Visibility**: filtered-out task items are either removed from the DOM or
   marked `hidden`; `#empty-state` visibility is toggled via its `hidden`
   attribute.
3. **Completion**: a task's completed state is exposed through its
   `.task-item__toggle` checkbox.
4. **Priority**: rendered items carry the picker's own modifier classes,
   `priority-dot--low|medium|high`, on the `.priority-dot` element.
5. **Edit mode**: reuses `#task-dialog` with `#dialog-title` = "Edit task" and
   a save button labelled "Save".
6. **Summary**: `#footer-summary` reads `0 tasks` / `1 task` / `N tasks`.
7. **Sorting**: default is newest-first; `due-asc` sorts tasks without a due
   date last; `priority-desc` orders high > medium > low; `alpha-asc` is
   case-insensitive.
8. **Storage**: persisted to localStorage under any key(s); the suite captures
   every key on "reload", so the key name is free.

If a behavioral choice needs to change (e.g., pluralization), change the test
in the same commit as the behavior — the suite is the specification.
