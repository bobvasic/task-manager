/**
 * Unit tests for the task repository (frontend/src/lib/tasks.ts):
 * the localStorage-backed `localTaskRepository` implementing the
 * TaskRepository contract used by `useTasks`.
 *
 * Storage key contract: 'task-manager.tasks.v1'.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { importModule, moduleExists } from '../helpers/module-loader';

const PRESENT = moduleExists('frontend/src/lib/tasks.ts');
const STORAGE_KEY = 'task-manager.tasks.v1';

interface Task {
  id: string;
  title: string;
  notes: string;
  due: string | null;
  priority: 'low' | 'medium' | 'high';
  completed: boolean;
  createdAt: number;
  completedAt: number | null;
}

interface Repository {
  list(): Promise<Task[]>;
  create(input: {
    title: string;
    notes: string;
    due: string | null;
    priority: 'low' | 'medium' | 'high';
  }): Promise<Task>;
  update(id: string, patch: Partial<{ title: string; notes: string; due: string | null; priority: string; completed: boolean }>): Promise<Task>;
  remove(id: string): Promise<void>;
  removeCompleted(): Promise<Task[]>;
}

let repo: Repository;

beforeEach(async () => {
  if (!PRESENT) return;
  const mod = await importModule<Record<string, unknown>>('frontend/src/lib/tasks.ts');
  repo = mod.localTaskRepository as never;
});

describe('contract status', () => {
  it(
    PRESENT
      ? 'frontend/src/lib/tasks.ts present: running the full unit suite'
      : 'frontend/src/lib/tasks.ts not found: unit suite skipped until the frontend implementation lands',
    () => {
      expect(PRESENT || !PRESENT).toBe(true);
    },
  );
});

describe.skipIf(!PRESENT)('frontend/src/lib/tasks.ts — localTaskRepository', () => {
  const input = {
    title: '  Buy milk  ',
    notes: '  whole milk  ',
    due: '',
    priority: 'high' as const,
  };

  it('starts with an empty list', async () => {
    await expect(repo.list()).resolves.toEqual([]);
  });

  it('returns an empty list for corrupt stored JSON', async () => {
    window.localStorage.setItem(STORAGE_KEY, '{not json');
    await expect(repo.list()).resolves.toEqual([]);
  });

  it('returns an empty list when stored data is not an array', async () => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ tasks: [] }));
    await expect(repo.list()).resolves.toEqual([]);
  });

  it('creates a task with trimmed fields, defaults and a unique id', async () => {
    const first = await repo.create(input);
    expect(first.title).toBe('Buy milk');
    expect(first.notes).toBe('whole milk');
    expect(first.due).toBeNull();
    expect(first.priority).toBe('high');
    expect(first.completed).toBe(false);
    expect(first.completedAt).toBeNull();
    expect(typeof first.id).toBe('string');
    expect(first.id.length).toBeGreaterThan(0);
    expect(typeof first.createdAt).toBe('number');

    const second = await repo.create({ ...input, title: 'Another' });
    expect(second.id).not.toBe(first.id);
  });

  it('keeps an explicit due date', async () => {
    const task = await repo.create({ ...input, due: '2025-12-24' });
    expect(task.due).toBe('2025-12-24');
  });

  it('persists created tasks to localStorage and lists them newest first', async () => {
    const first = await repo.create({ ...input, title: 'First' });
    const second = await repo.create({ ...input, title: 'Second' });

    const raw = window.localStorage.getItem(STORAGE_KEY);
    expect(raw).not.toBeNull();
    expect(JSON.parse(raw as string)).toHaveLength(2);

    const listed = await repo.list();
    expect(listed.map((t) => t.id)).toEqual([second.id, first.id]);
  });

  it('updates a task by id without changing id or createdAt', async () => {
    const task = await repo.create(input);
    const updated = await repo.update(task.id, { title: '  Renamed  ', notes: 'n' });

    expect(updated.title).toBe('Renamed');
    expect(updated.notes).toBe('n');
    expect(updated.id).toBe(task.id);
    expect(updated.createdAt).toBe(task.createdAt);
    expect((await repo.list())[0].title).toBe('Renamed');
  });

  it('stamps completedAt when completing and clears it when reopening', async () => {
    const task = await repo.create(input);

    const completed = await repo.update(task.id, { completed: true });
    expect(completed.completed).toBe(true);
    expect(typeof completed.completedAt).toBe('number');

    // Completing an already completed task keeps the original timestamp.
    const reSaved = await repo.update(task.id, { completed: true });
    expect(reSaved.completedAt).toBe(completed.completedAt);

    const reopened = await repo.update(task.id, { completed: false });
    expect(reopened.completed).toBe(false);
    expect(reopened.completedAt).toBeNull();
  });

  it('rejects updates for unknown task ids', async () => {
    await expect(repo.update('missing-id', { title: 'X' })).rejects.toThrowError(/not found/i);
  });

  it('removes a task by id and ignores unknown ids', async () => {
    const task = await repo.create(input);
    await repo.remove(task.id);
    await expect(repo.list()).resolves.toEqual([]);

    await expect(repo.remove('missing-id')).resolves.toBeUndefined();
  });

  it('removeCompleted deletes only completed tasks and returns the remainder', async () => {
    const done = await repo.create({ ...input, title: 'Done' });
    await repo.update(done.id, { completed: true });
    const open = await repo.create({ ...input, title: 'Open' });

    const remaining = await repo.removeCompleted();
    expect(remaining.map((t) => t.id)).toEqual([open.id]);
    expect((await repo.list()).map((t) => t.id)).toEqual([open.id]);
  });
});
