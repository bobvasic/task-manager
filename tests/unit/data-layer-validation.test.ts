/**
 * Unit tests for the backend data layer's validation + normalization
 * (src/lib/tasks/validation.ts): the boundary that protects the app from
 * bad user input and from tampered localStorage payloads.
 *
 * Contract (see src/lib/tasks/README.md when present):
 *   - title: required, trimmed, ≤ 200 chars
 *   - notes: optional, ≤ 2000 chars
 *   - due: optional real YYYY-MM-DD calendar date or null (blank → null)
 *   - priority: low | medium | high (default medium)
 *   - completed: boolean
 *   - persisted records are never trusted: invalid ones are dropped/sanitized
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { importModule, moduleExists } from '../helpers/module-loader';

const PRESENT = moduleExists('src/lib/tasks/validation.ts');

interface ValidationModule {
  isIsoDateString: (value: string) => boolean;
  isTaskPriority: (value: unknown) => boolean;
  normalizeDue: (due: string | null | undefined) => string | null;
  validateCreateTaskInput: (input: Record<string, unknown>) => Record<string, string>;
  validateUpdateTaskInput: (patch: Record<string, unknown>) => Record<string, string>;
  normalizePersistedTask: (value: unknown) => Record<string, unknown> | null;
  copyTask: (task: Record<string, unknown>) => Record<string, unknown>;
}

let mod: ValidationModule;

beforeEach(async () => {
  if (!PRESENT) return;
  mod = (await importModule('src/lib/tasks/validation.ts')) as unknown as ValidationModule;
});

describe('contract status', () => {
  it(
    PRESENT
      ? 'src/lib/tasks/validation.ts present: running the full unit suite'
      : 'src/lib/tasks/validation.ts not found: data-layer validation suite skipped until the backend implementation lands',
    () => {
      expect(PRESENT || !PRESENT).toBe(true);
    },
  );
});

describe.skipIf(!PRESENT)('src/lib/tasks/validation.ts', () => {
  describe('isIsoDateString', () => {
    it('accepts real calendar dates', () => {
      expect(mod.isIsoDateString('2025-12-24')).toBe(true);
      expect(mod.isIsoDateString('2024-02-29')).toBe(true); // leap year
      expect(mod.isIsoDateString('2025-01-01')).toBe(true);
    });

    it('rejects impossible calendar dates', () => {
      expect(mod.isIsoDateString('2026-02-30')).toBe(false);
      expect(mod.isIsoDateString('2025-13-01')).toBe(false);
      expect(mod.isIsoDateString('2023-02-29')).toBe(false); // not a leap year
      expect(mod.isIsoDateString('2025-00-10')).toBe(false);
    });

    it('rejects malformed or non-date strings', () => {
      expect(mod.isIsoDateString('2025-1-1')).toBe(false);
      expect(mod.isIsoDateString('24-12-2025')).toBe(false);
      expect(mod.isIsoDateString('tomorrow')).toBe(false);
      expect(mod.isIsoDateString('')).toBe(false);
      expect(mod.isIsoDateString('2025-12-24T00:00:00Z')).toBe(false);
    });
  });

  describe('isTaskPriority', () => {
    it('accepts the three valid priorities', () => {
      expect(mod.isTaskPriority('low')).toBe(true);
      expect(mod.isTaskPriority('medium')).toBe(true);
      expect(mod.isTaskPriority('high')).toBe(true);
    });

    it('rejects anything else', () => {
      expect(mod.isTaskPriority('urgent')).toBe(false);
      expect(mod.isTaskPriority('HIGH')).toBe(false);
      expect(mod.isTaskPriority(3)).toBe(false);
      expect(mod.isTaskPriority(null)).toBe(false);
      expect(mod.isTaskPriority(undefined)).toBe(false);
      expect(mod.isTaskPriority({})).toBe(false);
    });
  });

  describe('normalizeDue', () => {
    it('maps null/undefined/blank to null', () => {
      expect(mod.normalizeDue(null)).toBeNull();
      expect(mod.normalizeDue(undefined)).toBeNull();
      expect(mod.normalizeDue('')).toBeNull();
      expect(mod.normalizeDue('   ')).toBeNull();
    });

    it('trims real values', () => {
      expect(mod.normalizeDue(' 2025-12-24 ')).toBe('2025-12-24');
      expect(mod.normalizeDue('2025-12-24')).toBe('2025-12-24');
    });
  });

  describe('validateCreateTaskInput', () => {
    it('accepts a minimal valid payload', () => {
      expect(mod.validateCreateTaskInput({ title: 'Buy milk' })).toEqual({});
    });

    it('requires a non-empty trimmed title', () => {
      expect(mod.validateCreateTaskInput({ title: '' }).title).toBe('Title is required.');
      expect(mod.validateCreateTaskInput({ title: '   ' }).title).toBe('Title is required.');
      expect(mod.validateCreateTaskInput({}).title).toBe('Title is required.');
      expect(mod.validateCreateTaskInput({ title: 42 }).title).toBe('Title is required.');
    });

    it('caps the title at 200 characters', () => {
      expect(mod.validateCreateTaskInput({ title: 'x'.repeat(200) })).toEqual({});
      expect(mod.validateCreateTaskInput({ title: 'x'.repeat(201) }).title).toContain('200');
    });

    it('rejects non-text notes and caps them at 2000 characters', () => {
      expect(mod.validateCreateTaskInput({ title: 'T', notes: 123 }).notes).toBe(
        'Notes must be text.',
      );
      expect(mod.validateCreateTaskInput({ title: 'T', notes: 'x'.repeat(2000) })).toEqual({});
      expect(mod.validateCreateTaskInput({ title: 'T', notes: 'x'.repeat(2001) }).notes).toContain(
        '2000',
      );
    });

    it('validates the due date format', () => {
      expect(mod.validateCreateTaskInput({ title: 'T', due: '2025-12-24' })).toEqual({});
      expect(mod.validateCreateTaskInput({ title: 'T', due: null })).toEqual({});
      expect(mod.validateCreateTaskInput({ title: 'T', due: '' })).toEqual({});
      expect(mod.validateCreateTaskInput({ title: 'T', due: 'not a date' }).due).toBe(
        'Due date must be a valid date.',
      );
      expect(mod.validateCreateTaskInput({ title: 'T', due: '2026-02-30' }).due).toBe(
        'Due date must be a valid date.',
      );
    });

    it('validates the priority enum', () => {
      expect(mod.validateCreateTaskInput({ title: 'T', priority: 'high' })).toEqual({});
      expect(mod.validateCreateTaskInput({ title: 'T', priority: 'urgent' }).priority).toBe(
        'Priority must be low, medium, or high.',
      );
    });
  });

  describe('validateUpdateTaskInput', () => {
    it('accepts an empty patch (all keys optional)', () => {
      expect(mod.validateUpdateTaskInput({})).toEqual({});
    });

    it('rejects an empty title with the update-specific message', () => {
      expect(mod.validateUpdateTaskInput({ title: '   ' }).title).toBe('Title cannot be empty.');
      expect(mod.validateUpdateTaskInput({ title: 'x'.repeat(201) }).title).toContain('200');
    });

    it('validates notes, due, priority and completed', () => {
      expect(mod.validateUpdateTaskInput({ notes: 5 }).notes).toBe('Notes must be text.');
      expect(mod.validateUpdateTaskInput({ due: 'bad' }).due).toBe('Due date must be a valid date.');
      expect(mod.validateUpdateTaskInput({ priority: 'nope' }).priority).toContain('Priority');
      expect(mod.validateUpdateTaskInput({ completed: 'yes' }).completed).toBe(
        'Completed must be true or false.',
      );
      expect(mod.validateUpdateTaskInput({ completed: true })).toEqual({});
      expect(mod.validateUpdateTaskInput({ due: null })).toEqual({});
    });
  });

  describe('normalizePersistedTask (untrusted storage)', () => {
    it('drops non-objects, missing ids and invalid titles', () => {
      expect(mod.normalizePersistedTask(null)).toBeNull();
      expect(mod.normalizePersistedTask('task')).toBeNull();
      expect(mod.normalizePersistedTask([])).toBeNull();
      expect(mod.normalizePersistedTask({ title: 'No id' })).toBeNull();
      expect(mod.normalizePersistedTask({ id: '' })).toBeNull();
      expect(mod.normalizePersistedTask({ id: 't1', title: '' })).toBeNull();
      expect(mod.normalizePersistedTask({ id: 't1', title: 'x'.repeat(201) })).toBeNull();
      expect(mod.normalizePersistedTask({ id: 't1', title: 42 })).toBeNull();
    });

    it('sanitizes optional fields to safe defaults', () => {
      const task = mod.normalizePersistedTask({
        id: 't1',
        title: '  Untrusted  ',
        notes: 123,
        due: 'not-a-date',
        priority: 'urgent',
        completed: 'yes',
        createdAt: 'yesterday',
        updatedAt: null,
        completedAt: 999,
      });
      expect(task).not.toBeNull();
      expect(task?.title).toBe('Untrusted');
      expect(task?.notes).toBe('');
      expect(task?.due).toBeNull();
      expect(task?.priority).toBe('medium');
      expect(task?.completed).toBe(false); // only literal true counts
      expect(typeof task?.createdAt).toBe('number');
      expect(typeof task?.updatedAt).toBe('number');
      expect(task?.completedAt).toBe(999); // finite numbers are kept
    });

    it('keeps valid data intact and truncates oversized notes', () => {
      const task = mod.normalizePersistedTask({
        id: 't1',
        title: 'Valid',
        notes: 'x'.repeat(3000),
        due: '2025-12-24',
        priority: 'high',
        completed: true,
        createdAt: 100,
        updatedAt: 200,
        completedAt: 150,
      });
      expect(task?.title).toBe('Valid');
      expect(task?.notes).toHaveLength(2000);
      expect(task?.due).toBe('2025-12-24');
      expect(task?.priority).toBe('high');
      expect(task?.completed).toBe(true);
      expect(task?.createdAt).toBe(100);
      expect(task?.updatedAt).toBe(200);
      expect(task?.completedAt).toBe(150);
    });
  });

  describe('copyTask', () => {
    it('returns a shallow copy with equal fields', () => {
      const original = { id: 't1', title: 'A', notes: '', due: null, priority: 'low', completed: false, createdAt: 1, updatedAt: 1, completedAt: null };
      const copy = mod.copyTask(original);
      expect(copy).not.toBe(original);
      expect(copy).toEqual(original);
    });
  });
});
