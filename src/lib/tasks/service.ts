/**
 * Service layer — the single integration point the React UI talks to.
 *
 * `TaskService` is the application-facing contract. `LocalTaskService`
 * implements it against local persistence today; a future REST-backed
 * implementation can drop in without touching the UI, because every method
 * is async and every failure is a typed `TaskError`.
 *
 * The service also owns validation: create/update payloads are checked
 * before they reach the repository, and `TaskValidationError.errors` is
 * shaped for inline form display.
 *
 * Reactivity: `subscribe` + `getSnapshot` map directly onto
 * `useSyncExternalStore`, so any component can stay in sync with the store.
 */
import { TaskValidationError } from './errors';
import { TaskRepository } from './repository';
import { createTaskStore } from './storage';
import type { TaskStore } from './storage';
import {
  normalizeDue,
  validateCreateTaskInput,
  validateUpdateTaskInput,
} from './validation';
import type {
  CreateTaskInput,
  Task,
  TaskCounts,
  TaskQuery,
  UpdateTaskInput,
} from './types';

export interface TaskService {
  /** Lists tasks for the given filter/search/sort query. */
  list(query?: TaskQuery): Promise<Task[]>;
  /** Fetches one task; rejects with `TaskNotFoundError` for unknown ids. */
  get(id: string): Promise<Task>;
  /**
   * Stable read-only snapshot of all tasks, for `useSyncExternalStore`.
   * The reference only changes when the task list actually changes.
   */
  getSnapshot(): readonly Task[];
  /** Validates and creates a task; rejects with `TaskValidationError` on bad input. */
  create(input: CreateTaskInput): Promise<Task>;
  /** Validates and patches a task; rejects with `TaskNotFoundError` or `TaskValidationError`. */
  update(id: string, patch: UpdateTaskInput): Promise<Task>;
  /** Deletes a task; rejects with `TaskNotFoundError` for unknown ids. */
  remove(id: string): Promise<void>;
  /** Deletes every completed task and returns how many were removed. */
  clearCompleted(): Promise<number>;
  /** Current status counts (all / active / completed). */
  counts(): Promise<TaskCounts>;
  /** Subscribes to change notifications; returns an unsubscribe function. */
  subscribe(listener: () => void): () => void;
}

export interface LocalTaskServiceOptions {
  /** Custom store (e.g. `MemoryTaskStore` in tests). Defaults to the best available. */
  store?: TaskStore;
  /** Injectable clock for deterministic tests. */
  clock?: () => number;
  /** Injectable id source for deterministic tests. */
  idFactory?: () => string;
}

export class LocalTaskService implements TaskService {
  private readonly repo: TaskRepository;
  private readonly listeners = new Set<() => void>();

  constructor(options: LocalTaskServiceOptions = {}) {
    const store = options.store ?? createTaskStore();
    this.repo = new TaskRepository({
      store,
      ...(options.clock !== undefined ? { clock: options.clock } : {}),
      ...(options.idFactory !== undefined ? { idFactory: options.idFactory } : {}),
    });
  }

  async list(query: TaskQuery = {}): Promise<Task[]> {
    return this.repo.list(query);
  }

  async get(id: string): Promise<Task> {
    return this.repo.require(id);
  }

  getSnapshot(): readonly Task[] {
    return this.repo.getSnapshot();
  }

  async create(input: CreateTaskInput): Promise<Task> {
    const errors = validateCreateTaskInput(input);
    if (Object.keys(errors).length > 0) throw new TaskValidationError(errors);

    const task = this.repo.create({
      title: typeof input.title === 'string' ? input.title.trim() : '',
      notes: typeof input.notes === 'string' ? input.notes : '',
      due: normalizeDue(input.due),
      ...(input.priority !== undefined ? { priority: input.priority } : {}),
    });
    this.notify();
    return task;
  }

  async update(id: string, patch: UpdateTaskInput): Promise<Task> {
    const errors = validateUpdateTaskInput(patch);
    if (Object.keys(errors).length > 0) throw new TaskValidationError(errors);

    const cleaned: UpdateTaskInput = {};
    if (patch.title !== undefined) cleaned.title = patch.title.trim();
    if (patch.notes !== undefined) cleaned.notes = patch.notes;
    if (patch.due !== undefined) cleaned.due = normalizeDue(patch.due);
    if (patch.priority !== undefined) cleaned.priority = patch.priority;
    if (patch.completed !== undefined) cleaned.completed = patch.completed;

    const task = this.repo.update(id, cleaned);
    this.notify();
    return task;
  }

  async remove(id: string): Promise<void> {
    this.repo.remove(id);
    this.notify();
  }

  async clearCompleted(): Promise<number> {
    const removed = this.repo.clearCompleted();
    if (removed > 0) this.notify();
    return removed;
  }

  async counts(): Promise<TaskCounts> {
    return this.repo.counts();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    for (const listener of this.listeners) {
      try {
        listener();
      } catch (cause) {
        console.error('Task service listener failed.', cause);
      }
    }
  }
}

/** Convenience factory returning the best available local implementation. */
export function createTaskService(
  options: LocalTaskServiceOptions = {},
): TaskService {
  return new LocalTaskService(options);
}
