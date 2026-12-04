# Task Manager data layer (`src/lib/tasks`)

Backend share of the React + Tailwind + shadcn task manager: the domain model,
persistence and business logic that the UI renders and mutates. The module is
framework-free TypeScript — the React app consumes it through one service
interface, and a future REST backend can replace the local implementation
without any UI change.

## Module map

| File             | Responsibility                                                          |
| ---------------- | ----------------------------------------------------------------------- |
| `types.ts`       | Domain types, field limits, priority ranks (single source of truth)     |
| `errors.ts`      | Typed error classes: `TaskValidationError`, `TaskNotFoundError`, `TaskStorageError` |
| `validation.ts`  | Create/update validation, due-date checks, persisted-data sanitization   |
| `query.ts`       | Pure filter / search / sort / counts engine                             |
| `storage.ts`     | `TaskStore` contract, `LocalStorageTaskStore`, `MemoryTaskStore`, `createTaskStore()` |
| `repository.ts`  | In-memory CRUD over a store, timestamps, completed-transition logic     |
| `service.ts`     | `TaskService` interface + `LocalTaskService` + `createTaskService()`    |
| `index.ts`       | Public barrel — import everything from `src/lib/tasks`                  |

## Public API (what the frontend should call)

```ts
import { createTaskService } from '@/lib/tasks';

const service = createTaskService(); // localStorage-backed, memory fallback

await service.list({ filter: 'active', search: 'pay', sort: 'due-asc' });
await service.create({ title: 'Buy milk', notes: '', due: '2026-12-24', priority: 'high' });
await service.update(id, { completed: true });      // sets completedAt
await service.update(id, { due: null });            // clears the due date
await service.remove(id);
await service.clearCompleted();                     // → number removed
await service.counts();                             // → { all, active, completed }
await service.get(id);
```

Reactivity for `useSyncExternalStore` (header badges, list, footer stay in sync):

```ts
const tasks = useSyncExternalStore(service.subscribe, service.getSnapshot);
```

`getSnapshot()` returns a stable reference that only changes on real mutations.

## Validation rules (enforced before anything is persisted)

- `title` — required, trimmed, ≤ 200 chars (`TASK_TITLE_MAX_LENGTH`)
- `notes` — optional, ≤ 2000 chars (`TASK_NOTES_MAX_LENGTH`)
- `due` — optional `YYYY-MM-DD` real calendar date or `null` (blank → `null`)
- `priority` — one of `low | medium | high`, defaults to `medium`
- `completed` — boolean

Invalid input rejects with `TaskValidationError`, whose `errors` object maps
field names to messages ready for inline display under form controls.
Updating or deleting an unknown id rejects with `TaskNotFoundError`.

## Persistence contract

- Storage key: **`task-manager:tasks:v1`** (bump when the shape changes).
- Data read from storage is **never trusted**: unparseable payloads yield an
  empty list and structurally invalid records are dropped and sanitized.
- If `localStorage` is missing or blocked (privacy mode, quota), the service
  transparently falls back to an in-memory store so the app keeps working.
- Mutations replace the in-memory array immutably and persist the full list.

## Notes for the other agents

- **frontend-agent**: build the React + Tailwind + shadcn UI on top of this
  service. Replace the toolbar handlers with `service.list/create/update/…`;
  `counts()` feeds the All/Active/Completed badges and the footer summary.
- **test-agent**: use `new MemoryTaskStore(initialTasks)` plus the
  `clock`/`idFactory` options of `createTaskService` for deterministic tests;
  the pure `query.ts`/`validation.ts` functions are unit-testable in isolation.
- **security-agent**: input validation covers form fields (`validation.ts`)
  and untrusted storage payloads (`normalizePersistedTask`); rendering of
  `title`/`notes` is the UI's concern — React escapes by default.
