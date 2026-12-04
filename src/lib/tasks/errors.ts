import type { FieldErrors } from './types';

/** Base class for every error thrown by the task data layer. */
export class TaskError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, { cause: options?.cause });
    this.name = new.target.name;
  }
}

/**
 * Thrown by the service when user input fails validation.
 * `errors` maps field names to human-readable messages suitable for
 * inline display under the corresponding form control.
 */
export class TaskValidationError extends TaskError {
  readonly errors: FieldErrors;

  constructor(errors: FieldErrors) {
    super('Task input failed validation');
    this.errors = { ...errors };
  }
}

/** Thrown when reading, updating or removing a task id that does not exist. */
export class TaskNotFoundError extends TaskError {
  constructor(id: string) {
    super(`Task not found: ${id}`);
  }
}

/**
 * Thrown when the persistence layer cannot be read or written
 * (blocked storage, quota exceeded, …). `cause` carries the original error.
 */
export class TaskStorageError extends TaskError {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
  }
}
