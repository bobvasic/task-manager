/**
 * Input validation and data normalization.
 *
 * Two boundaries are protected here:
 *   1. User input entering the service (create/update payloads).
 *   2. Untrusted data read back from persistent storage.
 *
 * All checks are structural (`unknown`-safe) — no `any` casts on the way in.
 */
import {
  TASK_NOTES_MAX_LENGTH,
  TASK_PRIORITIES,
  TASK_TITLE_MAX_LENGTH,
} from './types';
import type {
  CreateTaskInput,
  FieldErrors,
  Task,
  TaskPriority,
  UpdateTaskInput,
} from './types';

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** True for a real calendar date in `YYYY-MM-DD` form (rejects 2026-02-30). */
export function isIsoDateString(value: string): boolean {
  if (!ISO_DATE_PATTERN.test(value)) return false;
  const parts = value.split('-');
  const year = Number(parts[0] ?? '');
  const month = Number(parts[1] ?? '');
  const day = Number(parts[2] ?? '');
  const date = new Date(year, month - 1, day);
  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
}

/** Type guard for the priority union, safe on `unknown` input. */
export function isTaskPriority(value: unknown): value is TaskPriority {
  return (
    typeof value === 'string' && TASK_PRIORITIES.includes(value as TaskPriority)
  );
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Normalizes a due-date value: `null`/`undefined`/blank stay `null`,
 * otherwise the trimmed string is returned for the validator to check.
 */
export function normalizeDue(due: string | null | undefined): string | null {
  if (due == null) return null;
  const trimmed = due.trim();
  return trimmed === '' ? null : trimmed;
}

/** Validates a create payload. Empty result means the input is valid. */
export function validateCreateTaskInput(input: CreateTaskInput): FieldErrors {
  const errors: FieldErrors = {};

  if (typeof input.title !== 'string' || input.title.trim() === '') {
    errors.title = 'Title is required.';
  } else if (input.title.trim().length > TASK_TITLE_MAX_LENGTH) {
    errors.title = `Title must be ${TASK_TITLE_MAX_LENGTH} characters or fewer.`;
  }

  if (input.notes !== undefined) {
    if (typeof input.notes !== 'string') {
      errors.notes = 'Notes must be text.';
    } else if (input.notes.length > TASK_NOTES_MAX_LENGTH) {
      errors.notes = `Notes must be ${TASK_NOTES_MAX_LENGTH} characters or fewer.`;
    }
  }

  if (input.due !== undefined && input.due !== null) {
    const due = normalizeDue(input.due);
    if (due !== null && !isIsoDateString(due)) {
      errors.due = 'Due date must be a valid date.';
    }
  }

  if (input.priority !== undefined && !isTaskPriority(input.priority)) {
    errors.priority = 'Priority must be low, medium, or high.';
  }

  return errors;
}

/** Validates an update payload. Absent keys are ignored; empty result is valid. */
export function validateUpdateTaskInput(patch: UpdateTaskInput): FieldErrors {
  const errors: FieldErrors = {};

  if (patch.title !== undefined) {
    if (typeof patch.title !== 'string' || patch.title.trim() === '') {
      errors.title = 'Title cannot be empty.';
    } else if (patch.title.trim().length > TASK_TITLE_MAX_LENGTH) {
      errors.title = `Title must be ${TASK_TITLE_MAX_LENGTH} characters or fewer.`;
    }
  }

  if (patch.notes !== undefined) {
    if (typeof patch.notes !== 'string') {
      errors.notes = 'Notes must be text.';
    } else if (patch.notes.length > TASK_NOTES_MAX_LENGTH) {
      errors.notes = `Notes must be ${TASK_NOTES_MAX_LENGTH} characters or fewer.`;
    }
  }

  if (patch.due !== undefined && patch.due !== null) {
    const due = normalizeDue(patch.due);
    if (due !== null && !isIsoDateString(due)) {
      errors.due = 'Due date must be a valid date.';
    }
  }

  if (patch.priority !== undefined && !isTaskPriority(patch.priority)) {
    errors.priority = 'Priority must be low, medium, or high.';
  }

  if (patch.completed !== undefined && typeof patch.completed !== 'boolean') {
    errors.completed = 'Completed must be true or false.';
  }

  return errors;
}

/**
 * Sanitizes one record read from persistent storage into a valid `Task`,
 * or returns `null` when the record is unusable and must be dropped.
 * This is the last line of defence against corrupted or tampered storage.
 */
export function normalizePersistedTask(value: unknown): Task | null {
  if (typeof value !== 'object' || value === null) return null;
  const raw = value as Record<string, unknown>;

  const id = raw['id'];
  const title = raw['title'];
  if (typeof id !== 'string' || id.length === 0) return null;
  if (
    typeof title !== 'string' ||
    title.trim() === '' ||
    title.length > TASK_TITLE_MAX_LENGTH
  ) {
    return null;
  }

  const notes =
    typeof raw['notes'] === 'string'
      ? raw['notes'].slice(0, TASK_NOTES_MAX_LENGTH)
      : '';
  const due =
    typeof raw['due'] === 'string' && isIsoDateString(raw['due'])
      ? raw['due']
      : null;
  const priority = isTaskPriority(raw['priority']) ? raw['priority'] : 'medium';
  const completed = raw['completed'] === true;
  const now = Date.now();

  return {
    id,
    title: title.trim(),
    notes,
    due,
    priority,
    completed,
    createdAt: isFiniteNumber(raw['createdAt']) ? raw['createdAt'] : now,
    updatedAt: isFiniteNumber(raw['updatedAt']) ? raw['updatedAt'] : now,
    completedAt: isFiniteNumber(raw['completedAt']) ? raw['completedAt'] : null,
  };
}

/** Shallow copy used to keep the repository's snapshot referentially safe. */
export function copyTask(task: Task): Task {
  return { ...task };
}
