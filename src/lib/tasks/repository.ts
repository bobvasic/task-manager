/**
 * In-memory repository over a `TaskStore`.
 *
 * Responsibilities: CRUD, timestamps, completed-transition bookkeeping and
 * persistence. It assumes inputs are already validated and normalized (the
 * service owns validation); callers that skip the service must normalize
 * their own payloads.
 *
 * The internal array is treated immutably — every mutation replaces it with
 * a new array — so the snapshot exposed to `useSyncExternalStore` stays
 * referentially stable between changes.
 */
import { TaskNotFoundError } from './errors';
import { countTasks, queryTasks } from './query';
import { copyTask } from './validation';
import type { TaskStore } from './storage';
import type {
  CreateTaskInput,
  Task,
  TaskCounts,
  TaskQuery,
  UpdateTaskInput,
} from './types';

/** Generates collision-safe ids, preferring `crypto.randomUUID` when present. */
export function createId(now: () => number = Date.now): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `task_${now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export interface TaskRepositoryOptions {
  store: TaskStore;
  /** Injectable clock so tests can control timestamps. */
  clock?: () => number;
  /** Injectable id source so tests can control ids. */
  idFactory?: () => string;
}

export class TaskRepository {
  private tasks: Task[];
  private readonly store: TaskStore;
  private readonly clock: () => number;
  private readonly idFactory: () => string;

  constructor(options: TaskRepositoryOptions) {
    this.store = options.store;
    this.tasks = options.store.load();
    this.clock = options.clock ?? Date.now;
    this.idFactory = options.idFactory ?? createId;
  }

  /** Filtered, searched and sorted copy of the tasks. */
  list(query: TaskQuery = {}): Task[] {
    return queryTasks(this.tasks, query);
  }

  /**
   * Stable snapshot of the underlying array. Returns the same reference
   * until the next mutation, so it is safe to feed `useSyncExternalStore`.
   * Callers must treat it as read-only.
   */
  getSnapshot(): readonly Task[] {
    return this.tasks;
  }

  get(id: string): Task | undefined {
    return this.tasks.find((task) => task.id === id);
  }

  /** Like `get`, but throws `TaskNotFoundError` for unknown ids. */
  require(id: string): Task {
    const task = this.get(id);
    if (task === undefined) throw new TaskNotFoundError(id);
    return task;
  }

  counts(): TaskCounts {
    return countTasks(this.tasks);
  }

  create(input: CreateTaskInput): Task {
    const now = this.clock();
    const task: Task = {
      id: this.idFactory(),
      title: input.title,
      notes: input.notes ?? '',
      due: input.due ?? null,
      priority: input.priority ?? 'medium',
      completed: false,
      createdAt: now,
      updatedAt: now,
      completedAt: null,
    };
    this.replace([...this.tasks, task]);
    return copyTask(task);
  }

  update(id: string, patch: UpdateTaskInput): Task {
    const index = this.tasks.findIndex((task) => task.id === id);
    if (index === -1) throw new TaskNotFoundError(id);
    const current = this.tasks[index];
    if (current === undefined) throw new TaskNotFoundError(id);
    if (Object.keys(patch).length === 0) return copyTask(current);

    const now = this.clock();
    const completed =
      patch.completed !== undefined ? patch.completed : current.completed;
    let completedAt = current.completedAt;
    if (patch.completed !== undefined && patch.completed !== current.completed) {
      completedAt = patch.completed ? now : null;
    }

    const updated: Task = {
      id: current.id,
      title: patch.title !== undefined ? patch.title : current.title,
      notes: patch.notes !== undefined ? patch.notes : current.notes,
      due: patch.due !== undefined ? patch.due : current.due,
      priority: patch.priority !== undefined ? patch.priority : current.priority,
      completed,
      createdAt: current.createdAt,
      updatedAt: now,
      completedAt,
    };

    const next = this.tasks.slice();
    next[index] = updated;
    this.replace(next);
    return copyTask(updated);
  }

  remove(id: string): void {
    const index = this.tasks.findIndex((task) => task.id === id);
    if (index === -1) throw new TaskNotFoundError(id);
    const next = this.tasks.slice();
    next.splice(index, 1);
    this.replace(next);
  }

  /** Removes completed tasks and returns how many were removed. */
  clearCompleted(): number {
    const remaining = this.tasks.filter((task) => !task.completed);
    const removed = this.tasks.length - remaining.length;
    if (removed > 0) this.replace(remaining);
    return removed;
  }

  private replace(next: readonly Task[]): void {
    this.tasks = next.map(copyTask);
    this.store.save(this.tasks);
  }
}
