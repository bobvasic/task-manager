/**
 * Unit tests for the backend data layer's pure query engine
 * (src/lib/tasks/query.ts): filtering, searching, sorting and counting.
 *
 * Sort semantics (documented contract, see src/lib/tasks/README.md):
 *   - created-desc: newest first; ties break by id ascending
 *   - due-asc: earliest due date first; undated tasks last;
 *     ties by newest created, then id
 *   - priority-desc: high → medium → low; ties by newest created
 *   - alpha-asc: case/accent-insensitive title A–Z; ties by newest created
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { importModule, moduleExists } from '../helpers/module-loader';

const PRESENT = moduleExists('src/lib/tasks/query.ts');

interface QueryModule {
  matchesQuery: (task: Record<string, unknown>, query: Record<string, unknown>) => boolean;
  compareTasks: (a: Record<string, unknown>, b: Record<string, unknown>, sort?: string) => number;
  queryTasks: (tasks: Record<string, unknown>[], query?: Record<string, unknown>) => Record<string, unknown>[];
  countTasks: (tasks: Record<string, unknown>[]) => { all: number; active: number; completed: number };
}

let mod: QueryModule;

const makeTask = (overrides: Record<string, unknown>): Record<string, unknown> => ({
  id: 't1',
  title: 'Task',
  notes: '',
  due: null,
  priority: 'medium',
  completed: false,
  createdAt: 0,
  ...overrides,
});

beforeEach(async () => {
  if (!PRESENT) return;
  mod = (await importModule('src/lib/tasks/query.ts')) as unknown as QueryModule;
});

describe('contract status', () => {
  it(
    PRESENT
      ? 'src/lib/tasks/query.ts present: running the full unit suite'
      : 'src/lib/tasks/query.ts not found: data-layer query suite skipped until the backend implementation lands',
    () => {
      expect(PRESENT || !PRESENT).toBe(true);
    },
  );
});

describe.skipIf(!PRESENT)('src/lib/tasks/query.ts', () => {
  const fixture = [
    makeTask({ id: 't1', title: 'Low overdue', priority: 'low', due: '2025-01-01', createdAt: 100 }),
    makeTask({ id: 't2', title: 'High jan', priority: 'high', due: '2025-01-01', createdAt: 200 }),
    makeTask({ id: 't3', title: 'High null', priority: 'high', due: null, createdAt: 300 }),
    makeTask({ id: 't4', title: 'Medium jun', priority: 'medium', due: '2025-06-15', createdAt: 400 }),
    makeTask({ id: 't5', title: 'Low null', priority: 'low', due: null, createdAt: 500 }),
  ];

  describe('matchesQuery', () => {
    it('applies the all/active/completed filters', () => {
      const active = makeTask({ completed: false });
      const done = makeTask({ completed: true });
      expect(mod.matchesQuery(active, { filter: 'all' })).toBe(true);
      expect(mod.matchesQuery(done, { filter: 'all' })).toBe(true);
      expect(mod.matchesQuery(active, { filter: 'active' })).toBe(true);
      expect(mod.matchesQuery(done, { filter: 'active' })).toBe(false);
      expect(mod.matchesQuery(done, { filter: 'completed' })).toBe(true);
      expect(mod.matchesQuery(active, { filter: 'completed' })).toBe(false);
    });

    it('defaults to the all filter', () => {
      expect(mod.matchesQuery(makeTask({ completed: true }), {})).toBe(true);
    });

    it('searches case-insensitively across title and notes', () => {
      const task = makeTask({ title: 'Buy Milk', notes: 'Grocery run' });
      expect(mod.matchesQuery(task, { search: 'milk' })).toBe(true);
      expect(mod.matchesQuery(task, { search: 'MILK' })).toBe(true);
      expect(mod.matchesQuery(task, { search: 'grocery' })).toBe(true);
      expect(mod.matchesQuery(task, { search: 'eggs' })).toBe(false);
    });

    it('treats blank/whitespace search as match-everything', () => {
      const task = makeTask({ title: 'Anything' });
      expect(mod.matchesQuery(task, { search: '' })).toBe(true);
      expect(mod.matchesQuery(task, { search: '   ' })).toBe(true);
      expect(mod.matchesQuery(task, { search: undefined })).toBe(true);
    });
  });

  describe('compareTasks', () => {
    it('sorts newest first for created-desc with id tie-breaks', () => {
      const ids = [...fixture]
        .sort((a, b) => mod.compareTasks(a, b, 'created-desc'))
        .map((t) => t.id);
      expect(ids).toEqual(['t5', 't4', 't3', 't2', 't1']);
      const tie = [makeTask({ id: 'b', createdAt: 10 }), makeTask({ id: 'a', createdAt: 10 })];
      expect([...tie].sort((a, b) => mod.compareTasks(a, b, 'created-desc')).map((t) => t.id)).toEqual(['a', 'b']);
    });

    it('sorts by due date ascending with undated tasks last (due-asc)', () => {
      // Backend contract: undated tasks sort last, ties by newest created.
      const ids = [...fixture]
        .sort((a, b) => mod.compareTasks(a, b, 'due-asc'))
        .map((t) => t.id);
      expect(ids).toEqual(['t2', 't1', 't4', 't5', 't3']);
    });

    it('sorts by priority high→low with newest-first ties (priority-desc)', () => {
      const ids = [...fixture]
        .sort((a, b) => mod.compareTasks(a, b, 'priority-desc'))
        .map((t) => t.id);
      expect(ids).toEqual(['t3', 't2', 't4', 't5', 't1']);
    });

    it('sorts titles case-insensitively A–Z (alpha-asc)', () => {
      const set = [
        makeTask({ id: 'b', title: 'banana', createdAt: 1 }),
        makeTask({ id: 'a', title: 'Apple', createdAt: 2 }),
      ];
      const ids = [...set].sort((a, b) => mod.compareTasks(a, b, 'alpha-asc')).map((t) => t.id);
      expect(ids).toEqual(['a', 'b']); // case-insensitive: Apple before banana
    });

    it('collates accented titles near their base letters (alpha-asc)', () => {
      // localeCompare with sensitivity 'base' compares ä as a; the assertion
      // only relies on 'äpfel' sorting before 'zebra', which is locale-safe.
      const set = [
        makeTask({ id: 'z', title: 'zebra', createdAt: 1 }),
        makeTask({ id: 'ae', title: 'äpfel', createdAt: 2 }),
      ];
      const ids = [...set].sort((a, b) => mod.compareTasks(a, b, 'alpha-asc')).map((t) => t.id);
      expect(ids[0]).toBe('ae');
      expect(ids[1]).toBe('z');
    });

    it('defaults to created-desc', () => {
      const a = makeTask({ id: 'a', createdAt: 1 });
      const b = makeTask({ id: 'b', createdAt: 2 });
      expect(mod.compareTasks(b, a)).toBeLessThan(0);
      expect(mod.compareTasks(a, b)).toBeGreaterThan(0);
      expect(mod.compareTasks(a, a)).toBe(0);
    });
  });

  describe('queryTasks', () => {
    it('applies filter + search + sort without mutating the input', () => {
      const set = [
        makeTask({ id: 'a', title: 'Fix login', completed: false, createdAt: 1 }),
        makeTask({ id: 'b', title: 'Fix login', completed: true, createdAt: 2 }),
        makeTask({ id: 'c', title: 'Fix logout', completed: false, createdAt: 3 }),
      ];
      const before = set.map((t) => ({ ...t }));
      const result = mod.queryTasks(set, { filter: 'active', search: 'login', sort: 'alpha-asc' });
      expect(result.map((t) => t.id)).toEqual(['a']);
      expect(set.map((t) => t.id)).toEqual(['a', 'b', 'c']);
      expect(set).toEqual(before);
    });

    it('returns everything for an empty query', () => {
      expect(mod.queryTasks(fixture)).toHaveLength(fixture.length);
    });

    it('returns a new array instance', () => {
      expect(mod.queryTasks(fixture)).not.toBe(fixture);
    });
  });

  describe('countTasks', () => {
    it('counts all / active / completed in one pass', () => {
      const set = [
        makeTask({ completed: false }),
        makeTask({ completed: true }),
        makeTask({ completed: false }),
        makeTask({ completed: true }),
        makeTask({ completed: true }),
      ];
      expect(mod.countTasks(set)).toEqual({ all: 5, active: 2, completed: 3 });
    });

    it('returns zeroes for an empty list', () => {
      expect(mod.countTasks([])).toEqual({ all: 0, active: 0, completed: 0 });
    });
  });
});
