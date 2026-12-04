/**
 * Domain types and constants for the task manager.
 *
 * Everything the UI renders or edits flows through these shapes. Keep this
 * module dependency-free: it is the single source of truth that the frontend
 * (React + Tailwind + shadcn), the test suite and the security review import.
 */

/** Priority levels for tasks, from least to most urgent. */
export type TaskPriority = 'low' | 'medium' | 'high';

/** All valid priorities in UI display order. */
export const TASK_PRIORITIES: readonly TaskPriority[] = ['low', 'medium', 'high'];

/**
 * Numeric rank used by the priority sort and available to the UI for
 * visual weighting (badges, borders, dot colours).
 */
export const TASK_PRIORITY_RANK: Readonly<Record<TaskPriority, number>> = {
  low: 1,
  medium: 2,
  high: 3,
};

/** Status filters offered by the toolbar tabs. */
export type TaskFilter = 'all' | 'active' | 'completed';

/** Sort options offered by the toolbar select. */
export type TaskSortKey =
  | 'created-desc'
  | 'due-asc'
  | 'priority-desc'
  | 'alpha-asc';

/** A persisted task. Timestamps are Unix epoch milliseconds. */
export interface Task {
  /** Stable unique identifier. */
  id: string;
  /** Single-line summary. Trimmed, 1..200 characters. */
  title: string;
  /** Optional details. 0..2000 characters. */
  notes: string;
  /** Due date as an ISO calendar date (`YYYY-MM-DD`), or `null` when unset. */
  due: string | null;
  priority: TaskPriority;
  completed: boolean;
  createdAt: number;
  updatedAt: number;
  /** Set when the task is completed, `null` while active or after un-completing. */
  completedAt: number | null;
}

/** User-supplied fields when creating a task. */
export interface CreateTaskInput {
  title: string;
  notes?: string;
  due?: string | null;
  priority?: TaskPriority;
}

/** Partial fields accepted when updating a task. Absent keys are left untouched. */
export interface UpdateTaskInput {
  title?: string;
  notes?: string;
  due?: string | null;
  priority?: TaskPriority;
  completed?: boolean;
}

/** Query options for listing tasks. */
export interface TaskQuery {
  filter?: TaskFilter;
  /** Case-insensitive substring match against title and notes. */
  search?: string;
  sort?: TaskSortKey;
}

/** Number of tasks in each status bucket. */
export interface TaskCounts {
  all: number;
  active: number;
  completed: number;
}

/** Per-field validation messages, keyed by input field name. */
export type FieldErrors = Partial<
  Record<'title' | 'notes' | 'due' | 'priority' | 'completed', string>
>;

/** Length limits, kept in one place for both the UI and the validator. */
export const TASK_TITLE_MAX_LENGTH = 200;
export const TASK_NOTES_MAX_LENGTH = 2000;
