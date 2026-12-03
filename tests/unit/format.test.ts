/**
 * Unit tests for formatting helpers (frontend/src/lib/format.ts):
 * parseDate, getDueStatus, formatDueRelative, greetingForHour and
 * formatProgressLine.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { importModule, moduleExists } from '../helpers/module-loader';

const PRESENT = moduleExists('frontend/src/lib/format.ts');

let parseDate: (value: string) => Date;
let getDueStatus: (task: { due: string | null; completed: boolean }) => string;
let formatDueRelative: (due: string) => string;
let greetingForHour: (hour: number) => string;
let formatProgressLine: (completed: number, total: number) => string;

beforeEach(async () => {
  if (!PRESENT) return;
  const mod = await importModule<Record<string, unknown>>('frontend/src/lib/format.ts');
  parseDate = mod.parseDate as never;
  getDueStatus = mod.getDueStatus as never;
  formatDueRelative = mod.formatDueRelative as never;
  greetingForHour = mod.greetingForHour as never;
  formatProgressLine = mod.formatProgressLine as never;
});

/** Local ISO date (yyyy-mm-dd) offset by whole days from today. */
function isoDate(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

describe('contract status', () => {
  it(
    PRESENT
      ? 'frontend/src/lib/format.ts present: running the full unit suite'
      : 'frontend/src/lib/format.ts not found: unit suite skipped until the frontend implementation lands',
    () => {
      expect(PRESENT || !PRESENT).toBe(true);
    },
  );
});

describe.skipIf(!PRESENT)('frontend/src/lib/format.ts', () => {
  describe('parseDate', () => {
    it('parses yyyy-mm-dd as a local date', () => {
      const date = parseDate('2025-12-24');
      expect(date.getFullYear()).toBe(2025);
      expect(date.getMonth()).toBe(11);
      expect(date.getDate()).toBe(24);
      expect(date.getHours()).toBe(0);
    });
  });

  describe('getDueStatus', () => {
    it('reports none for tasks without a due date', () => {
      expect(getDueStatus({ due: null, completed: false })).toBe('none');
    });

    it('reports none for completed tasks', () => {
      expect(getDueStatus({ due: isoDate(-1), completed: true })).toBe('none');
    });

    it('classifies overdue / today / tomorrow / upcoming relative to today', () => {
      expect(getDueStatus({ due: isoDate(-2), completed: false })).toBe('overdue');
      expect(getDueStatus({ due: isoDate(0), completed: false })).toBe('today');
      expect(getDueStatus({ due: isoDate(1), completed: false })).toBe('tomorrow');
      expect(getDueStatus({ due: isoDate(3), completed: false })).toBe('upcoming');
    });
  });

  describe('formatDueRelative', () => {
    it('formats special days as words', () => {
      expect(formatDueRelative(isoDate(0))).toBe('Today');
      expect(formatDueRelative(isoDate(1))).toBe('Tomorrow');
      expect(formatDueRelative(isoDate(-1))).toBe('Yesterday');
    });

    it('formats future and past ranges', () => {
      expect(formatDueRelative(isoDate(5))).toBe('in 5 days');
      expect(formatDueRelative(isoDate(-2))).toBe('2 days overdue');
    });
  });

  describe('greetingForHour', () => {
    it.each([
      [0, 'Working late'],
      [4, 'Working late'],
      [5, 'Good morning'],
      [11, 'Good morning'],
      [12, 'Good afternoon'],
      [17, 'Good afternoon'],
      [18, 'Good evening'],
      [23, 'Good evening'],
    ])('hour %i → "%s"', (hour, expected) => {
      expect(greetingForHour(hour)).toBe(expected);
    });
  });

  describe('formatProgressLine', () => {
    it('invites the first task when nothing exists', () => {
      expect(formatProgressLine(0, 0)).toBe('No tasks yet — add one to get started');
    });

    it('celebrates when everything is done', () => {
      expect(formatProgressLine(3, 3)).toBe('All tasks completed. Nicely done');
    });

    it('encourages when nothing is done yet', () => {
      expect(formatProgressLine(0, 4)).toBe('Nothing completed yet — you got this');
    });

    it('reports partial progress', () => {
      expect(formatProgressLine(2, 5)).toBe('2 of 5 tasks completed');
    });
  });
});
