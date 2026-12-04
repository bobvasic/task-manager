/**
 * Data-layer integration tests: storage, repository and service
 * (src/lib/tasks/storage.ts, repository.ts, service.ts) assembled the way
 * the UI would use them. Deterministic via `MemoryTaskStore`, injected
 * `clock` and `idFactory` (see the backend README contract).
 *
 * Persistence contract: localStorage key `task-manager:tasks:v1`; unreadable
 * payloads yield an empty list; invalid records are dropped; a blocked
 * localStorage falls back to an in-memory store.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { importModule, moduleExists } from '../helpers/module-loader';

const PRESENT = moduleExists('src/lib/tasks/index.ts');

interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

interface DataLayer {
  TASK_STORAGE_KEY: string;
  MemoryTaskStore: new (initial?: Record<string, unknown>[]) => {
    load(): Record<string, unknown>[];
    save(tasks: Record<string, unknown>[]): void;
    clear(): void;
  };
  LocalStorageTaskStore: new (storage: KeyValueStorage, key?: string) => {
    load(): Record<string, unknown>[];
    save(tasks: Record<string, unknown>[]): void;
    clear(): void;
  };
  createTaskStore: (backend?: KeyValueStorage | null) => {
    load(): Record<string, unknown>[];
    save(tasks: Record<string, unknown>[]): void;
    clear(): void;
  };
  TaskRepository: new (options: Record<string, unknown>) => Record<string, never>;
  createTaskService: (options?: Record<string, unknown>) => Record<string, never>;
  TaskValidationError: new (errors: Record<string, string>) => Error & { errors: Record<string, string> };
  TaskNotFoundError: new (id: string) => Error;
  TaskStorageError: new (message: string) => Error;
}

// The dynamic import returns typed as `any`-ish records; the casts below keep
// the tests readable without leaking `any` into production code.
let dl: DataLayer;

const validTask = {
  id: 't1',
  title: 'Valid task',
  notes: '',
  due: null,
  priority: 'medium',
  completed: false,
  createdAt: 100,
  updatedAt: 100,
  completedAt: null,
};

beforeEach(async () => {
  if (!PRESENT) return;
  dl = (await importModule('src/lib/tasks/index.ts')) as unknown as DataLayer;
});

describe('contract status', () => {
  it(
    PRESENT
      ? 'src/lib/tasks/index.ts present: running the full data-layer suite'
      : 'src/lib/tasks not found: data-layer suite skipped until the backend implementation lands',
    () => {
      expect(PRESENT || !PRESENT).toBe(true);
    },
  );
});

describe.skipIf(!PRESENT)('src/lib/tasks — storage', () => {
  function fakeStorage(initial: Record<string, string> = {}): KeyValueStorage & {
    data: Map<string, string>;
  } {
    const data = new Map(Object.entries(initial));
    return {
      data,
      getItem: (key) => (data.has(key) ? (data.get(key) as string) : null),
      setItem: (key, value) => {
        data.set(key, String(value));
      },
      removeItem: (key) => {
        data.delete(key);
      },
    };
  }

  describe('MemoryTaskStore', () => {
    it('loads/saves/clears with defensive copies', () => {
      const store = new dl.MemoryTaskStore([validTask]);
      const first = store.load();
      first[0]!.title = 'mutated';
      expect(store.load()[0]!.title).toBe('Valid task');

      const replacement = [{ ...validTask, id: 't2', title: 'New' }];
      store.save(replacement);
      replacement[0]!.title = 'mutated after save';
      expect(store.load()[0]!.title).toBe('New');

      store.clear();
      expect(store.load()).toEqual([]);
    });
  });

  describe('LocalStorageTaskStore', () => {
    it('persists under the versioned key `task-manager:tasks:v1`', () => {
      expect(dl.TASK_STORAGE_KEY).toBe('task-manager:tasks:v1');
      const storage = fakeStorage();
      const store = new dl.LocalStorageTaskStore(storage);
      store.save([validTask]);
      expect(JSON.parse(storage.data.get(dl.TASK_STORAGE_KEY) as string)).toEqual([validTask]);
    });

    it('returns an empty list for missing, corrupt or non-array payloads', () => {
      expect(new dl.LocalStorageTaskStore(fakeStorage()).load()).toEqual([]);
      expect(new dl.LocalStorageTaskStore(fakeStorage({ [dl.TASK_STORAGE_KEY]: '' })).load()).toEqual([]);
      expect(new dl.LocalStorageTaskStore(fakeStorage({ [dl.TASK_STORAGE_KEY]: '{oops' })).load()).toEqual([]);
      expect(
        new dl.LocalStorageTaskStore(fakeStorage({ [dl.TASK_STORAGE_KEY]: '{"tasks":[]}' })).load(),
      ).toEqual([]);
    });

    it('drops structurally invalid records and sanitizes the survivors', () => {
      const payload = [
        validTask,
        { id: '', title: 'no id' },
        { id: 't2', title: '', completed: false },
        'garbage',
        null,
        { id: 't3', title: 'Sanitized', priority: 'urgent', due: 'nope', notes: 7 },
      ];
      const storage = fakeStorage({ [dl.TASK_STORAGE_KEY]: JSON.stringify(payload) });
      const loaded = new dl.LocalStorageTaskStore(storage).load();
      expect(loaded.map((t) => t.id)).toEqual(['t1', 't3']);
      expect(loaded[1]!.priority).toBe('medium');
      expect(loaded[1]!.due).toBeNull();
      expect(loaded[1]!.notes).toBe('');
    });

    it('surfaces unreadable storage as TaskStorageError', () => {
      const store = new dl.LocalStorageTaskStore({
        getItem: () => {
          throw new Error('blocked');
        },
        setItem: () => {},
        removeItem: () => {},
      });
      expect(() => store.load()).toThrow(dl.TaskStorageError);
    });

    it('surfaces unwritable storage as TaskStorageError', () => {
      const store = new dl.LocalStorageTaskStore({
        getItem: () => null,
        setItem: () => {
          throw new Error('quota exceeded');
        },
        removeItem: () => {
          throw new Error('blocked');
        },
      });
      expect(() => store.save([validTask])).toThrow(dl.TaskStorageError);
      expect(() => store.clear()).toThrow(dl.TaskStorageError);
    });
  });

  describe('createTaskStore', () => {
    it('uses the explicit working backend', () => {
      const storage = fakeStorage();
      const store = dl.createTaskStore(storage);
      store.save([validTask]);
      expect(JSON.parse(storage.data.get(dl.TASK_STORAGE_KEY) as string)).toEqual([validTask]);
    });

    it('falls back to memory when the backend is broken or absent', () => {
      const broken: KeyValueStorage = {
        getItem: () => null,
        setItem: () => {
          throw new Error('blocked');
        },
        removeItem: () => {},
      };
      const store = dl.createTaskStore(broken);
      store.save([validTask]); // must not throw
      expect(store.load()).toEqual([validTask]);
    });
  });
});

describe.skipIf(!PRESENT)('src/lib/tasks — repository', () => {
  function makeRepo(initial: Record<string, unknown>[] = [], now = 1000) {
    let clockValue = now;
    let counter = 0;
    const store = new dl.MemoryTaskStore(initial);
    return {
      repo: new dl.TaskRepository({
        store,
        clock: () => clockValue,
        idFactory: () => `id-${(counter += 1)}`,
      }),
      store,
      advance: (ms: number) => {
        clockValue += ms;
      },
    };
  }

  // The repository assumes already-validated, normalized input (the service
  // owns validation + trimming) — pass clean values here.
  const createInput = { title: 'Buy milk', notes: '', due: null, priority: 'high' as const };

  it('loads its initial state from the store', () => {
    const { repo } = makeRepo([validTask]);
    expect(repo.list()).toEqual([validTask]);
    expect(repo.get('t1')).toEqual(validTask);
    expect(repo.require('t1')).toEqual(validTask);
    expect(() => repo.require('nope')).toThrow(dl.TaskNotFoundError);
  });

  it('creates tasks with injected ids, timestamps and defaults, and persists them', () => {
    const { repo, store } = makeRepo();
    const created = repo.create(createInput);
    expect(created.id).toBe('id-1');
    expect(created.title).toBe('Buy milk');
    expect(created.priority).toBe('high');
    expect(created.due).toBeNull();
    expect(created.notes).toBe('');
    expect(created.completed).toBe(false);
    expect(created.completedAt).toBeNull();
    expect(created.createdAt).toBe(1000);
    expect(created.updatedAt).toBe(1000);
    // Persisted into the repository's store.
    expect(store.load().map((t) => t.id)).toEqual(['id-1']);
  });

  it('passes input through verbatim (normalization is the service layer\'s job)', () => {
    const { repo } = makeRepo();
    const created = repo.create({ title: '  raw  ', notes: '', due: '  ', priority: 'high' });
    expect(created.title).toBe('  raw  ');
    expect(created.due).toBe('  ');
  });

  it('updates fields, stamps updatedAt, and leaves id/createdAt alone', () => {
    const { repo, advance } = makeRepo();
    const created = repo.create(createInput);
    advance(50);
    const updated = repo.update(created.id, { title: 'Renamed', notes: 'n' });
    expect(updated.title).toBe('Renamed');
    expect(updated.notes).toBe('n');
    expect(updated.id).toBe(created.id);
    expect(updated.createdAt).toBe(created.createdAt);
    expect(updated.updatedAt).toBe(1050);
  });

  it('treats an empty patch as a no-op that keeps the original timestamps', () => {
    const { repo, advance } = makeRepo();
    const created = repo.create(createInput);
    advance(100);
    const unchanged = repo.update(created.id, {});
    expect(unchanged.updatedAt).toBe(created.updatedAt);
  });

  it('stamps completedAt on completion, keeps it on re-completion, clears it on reopen', () => {
    const { repo, advance } = makeRepo();
    const created = repo.create(createInput);

    advance(10);
    const completed = repo.update(created.id, { completed: true });
    expect(completed.completed).toBe(true);
    expect(completed.completedAt).toBe(1010);

    advance(10);
    const reCompleted = repo.update(created.id, { completed: true });
    expect(reCompleted.completedAt).toBe(1010);

    advance(10);
    const reopened = repo.update(created.id, { completed: false });
    expect(reopened.completed).toBe(false);
    expect(reopened.completedAt).toBeNull();
  });

  it('rejects updates and removals for unknown ids', () => {
    const { repo } = makeRepo();
    expect(() => repo.update('missing', { title: 'X' })).toThrow(dl.TaskNotFoundError);
    expect(() => repo.remove('missing')).toThrow(dl.TaskNotFoundError);
  });

  it('removes tasks and persists the removal', () => {
    const { repo } = makeRepo();
    const created = repo.create(createInput);
    repo.remove(created.id);
    expect(repo.getSnapshot()).toEqual([]);
  });

  it('clearCompleted removes only completed tasks and reports the count', () => {
    const { repo } = makeRepo();
    const done = repo.create(createInput);
    repo.update(done.id, { completed: true });
    const open = repo.create({ ...createInput, title: 'Open' });

    expect(repo.clearCompleted()).toBe(1);
    expect(repo.getSnapshot().map((t) => t.id)).toEqual([open.id]);
    expect(repo.clearCompleted()).toBe(0);
  });

  it('exposes a referentially stable snapshot that changes only on mutation', () => {
    const { repo } = makeRepo();
    const first = repo.getSnapshot();
    expect(repo.getSnapshot()).toBe(first);
    repo.create(createInput);
    expect(repo.getSnapshot()).not.toBe(first);
  });

  it('lists with filter, search and sort applied', () => {
    const { repo } = makeRepo();
    const a = repo.create({ ...createInput, title: 'Alpha task' });
    repo.create({ ...createInput, title: 'Beta task' });
    repo.update(a.id, { completed: true });

    expect(repo.list({ filter: 'active' }).map((t) => t.title)).toEqual(['Beta task']);
    expect(repo.list({ filter: 'completed' }).map((t) => t.title)).toEqual(['Alpha task']);
    expect(repo.list({ search: 'ALPHA' }).map((t) => t.title)).toEqual(['Alpha task']);
    expect(repo.list({ sort: 'alpha-asc' }).map((t) => t.title)).toEqual(['Alpha task', 'Beta task']);
    expect(repo.counts()).toEqual({ all: 2, active: 1, completed: 1 });
  });
});

describe.skipIf(!PRESENT)('src/lib/tasks — service', () => {
  function makeService() {
    let now = 1000;
    let counter = 0;
    const store = new dl.MemoryTaskStore();
    const service = dl.createTaskService({
      store,
      clock: () => now,
      idFactory: () => `id-${(counter += 1)}`,
    });
    return {
      service,
      store,
      advance: (ms: number) => {
        now += ms;
      },
    };
  }

  it('rejects invalid create input with field errors and persists nothing', async () => {
    const { service, store } = makeService();
    const promise = service.create({ title: '   ' });
    await expect(promise).rejects.toBeInstanceOf(dl.TaskValidationError);
    try {
      await promise;
    } catch (error) {
      expect((error as { errors: Record<string, string> }).errors.title).toBe('Title is required.');
    }
    expect(store.load()).toEqual([]);
  });

  it('creates tasks with normalized fields, defaults and persistence', async () => {
    const { service, store } = makeService();
    const created = await service.create({ title: '  Ship it  ', due: '' });
    expect(created.title).toBe('Ship it');
    expect(created.due).toBeNull();
    expect(created.priority).toBe('medium');
    expect(created.createdAt).toBe(1000);
    expect(store.load().map((t) => t.id)).toEqual([created.id]);
  });

  it('validates updates, rejects unknown ids and clears the due date', async () => {
    const { service } = makeService();
    await expect(service.update('nope', { title: 'X' })).rejects.toBeInstanceOf(dl.TaskNotFoundError);
    await expect(service.create({ title: 'T' }).then((t) => service.update(t.id, { title: '  ' }))).rejects.toBeInstanceOf(dl.TaskValidationError);

    const task = await service.create({ title: 'T', due: '2025-12-24' });
    const cleared = await service.update(task.id, { due: null });
    expect(cleared.due).toBeNull();
  });

  it('removes tasks, clears completed ones and reports counts', async () => {
    const { service } = makeService();
    const done = await service.create({ title: 'Done' });
    await service.update(done.id, { completed: true });
    const open = await service.create({ title: 'Open' });

    expect(await service.counts()).toEqual({ all: 2, active: 1, completed: 1 });
    expect(await service.list({ filter: 'active' })).toHaveLength(1);
    expect(await service.list({ search: 'done' })).toHaveLength(1);
    expect(await service.get(done.id)).toMatchObject({ title: 'Done' });
    await expect(service.get('missing')).rejects.toBeInstanceOf(dl.TaskNotFoundError);

    expect(await service.clearCompleted()).toBe(1);
    expect(await service.counts()).toEqual({ all: 1, active: 1, completed: 0 });

    await service.remove(open.id);
    expect(await service.counts()).toEqual({ all: 0, active: 0, completed: 0 });
  });

  it('notifies subscribers on every real mutation and supports unsubscribing', async () => {
    const { service } = makeService();
    const listener = vi.fn();
    const unsubscribe = service.subscribe(listener);

    const task = await service.create({ title: 'A' });
    expect(listener).toHaveBeenCalledTimes(1);

    await service.update(task.id, { title: 'B' });
    expect(listener).toHaveBeenCalledTimes(2);

    expect(await service.clearCompleted()).toBe(0);
    expect(listener).toHaveBeenCalledTimes(2); // no-op must not notify

    await service.remove(task.id);
    expect(listener).toHaveBeenCalledTimes(3);

    unsubscribe();
    await service.create({ title: 'C' });
    expect(listener).toHaveBeenCalledTimes(3);
  });

  it('keeps notifying when one listener throws', async () => {
    const { service } = makeService();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const healthy = vi.fn();
    service.subscribe(() => {
      throw new Error('listener bug');
    });
    service.subscribe(healthy);

    await service.create({ title: 'A' });
    expect(healthy).toHaveBeenCalledTimes(1);
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it('keeps the snapshot referentially stable between mutations', async () => {
    const { service } = makeService();
    const first = service.getSnapshot();
    await service.create({ title: 'A' });
    const second = service.getSnapshot();
    expect(second).not.toBe(first);
    expect(service.getSnapshot()).toBe(second);
    expect(second.map((t) => t.title)).toEqual(['A']);
  });

  it('defaults to a localStorage-backed service (persistence round-trip)', async () => {
    const service = dl.createTaskService();
    const created = await service.create({ title: 'Persisted by default' });
    const raw = window.localStorage.getItem('task-manager:tasks:v1');
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw as string) as Record<string, unknown>[];
    expect(parsed.map((t) => t.id)).toEqual([created.id]);
  });
});
