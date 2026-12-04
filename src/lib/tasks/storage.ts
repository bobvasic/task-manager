/**
 * Persistence layer.
 *
 * `TaskStore` is the storage contract the repository depends on (dependency
 * inversion). Two implementations ship out of the box:
 *
 *  - `LocalStorageTaskStore` — persists under `task-manager:tasks:v1` in
 *    browser local storage; sanitizes anything it reads back.
 *  - `MemoryTaskStore` — in-memory fallback used when local storage is
 *    unavailable or blocked, and the recommended store for unit tests.
 *
 * `createTaskStore()` probes the environment and picks automatically.
 */
import { TaskStorageError } from './errors';
import { copyTask, normalizePersistedTask } from './validation';
import type { Task } from './types';

/** Versioned key used for persistence. Bump when the stored shape changes. */
export const TASK_STORAGE_KEY = 'task-manager:tasks:v1';

/** Structural subset of `Storage` (or Node's equivalents) that we need. */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** Persistence contract consumed by the repository. */
export interface TaskStore {
  /** Reads and sanitizes all tasks. */
  load(): Task[];
  /** Persists the full task list. */
  save(tasks: readonly Task[]): void;
  /** Removes the persisted list entirely. */
  clear(): void;
}

/** In-memory store. Data lives only as long as the process/page does. */
export class MemoryTaskStore implements TaskStore {
  private tasks: Task[];

  constructor(initial: readonly Task[] = []) {
    this.tasks = initial.map(copyTask);
  }

  load(): Task[] {
    return this.tasks.map(copyTask);
  }

  save(tasks: readonly Task[]): void {
    this.tasks = tasks.map(copyTask);
  }

  clear(): void {
    this.tasks = [];
  }
}

/**
 * Local-storage backed store.
 *
 * `load()` never trusts the persisted payload: unreadable JSON yields an
 * empty list and structurally invalid records are dropped silently, so a
 * corrupt or tampered key can never poison the in-memory state.
 */
export class LocalStorageTaskStore implements TaskStore {
  private readonly storage: KeyValueStorage;
  private readonly key: string;

  constructor(storage: KeyValueStorage, key: string = TASK_STORAGE_KEY) {
    this.storage = storage;
    this.key = key;
  }

  load(): Task[] {
    let raw: string | null;
    try {
      raw = this.storage.getItem(this.key);
    } catch (cause) {
      throw new TaskStorageError('Could not read task storage.', { cause });
    }
    if (raw === null || raw === '') return [];

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      // Unreadable payload — treat as empty rather than crashing the app.
      return [];
    }
    if (!Array.isArray(parsed)) return [];

    const tasks: Task[] = [];
    for (const item of parsed) {
      const task = normalizePersistedTask(item);
      if (task !== null) tasks.push(task);
    }
    return tasks;
  }

  save(tasks: readonly Task[]): void {
    try {
      this.storage.setItem(this.key, JSON.stringify(tasks));
    } catch (cause) {
      throw new TaskStorageError(
        'Could not persist tasks to local storage.',
        { cause },
      );
    }
  }

  clear(): void {
    try {
      this.storage.removeItem(this.key);
    } catch (cause) {
      throw new TaskStorageError('Could not clear task storage.', { cause });
    }
  }
}

/**
 * Creates the best store for the current environment.
 *
 * An explicit backend is used when given; otherwise `localStorage` is probed
 * for availability (some browsers throw when storage is blocked) and the
 * in-memory store is used as a safe fallback.
 */
export function createTaskStore(
  backend?: KeyValueStorage | null,
): TaskStore {
  const storage = backend ?? resolveDefaultStorage();
  if (storage === null || !isStorageUsable(storage)) {
    return new MemoryTaskStore();
  }
  return new LocalStorageTaskStore(storage);
}

function resolveDefaultStorage(): KeyValueStorage | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

function isStorageUsable(storage: KeyValueStorage): boolean {
  const probeKey = 'task-manager:probe';
  try {
    storage.setItem(probeKey, '1');
    const ok = storage.getItem(probeKey) === '1';
    storage.removeItem(probeKey);
    return ok;
  } catch {
    return false;
  }
}
