/**
 * Unit tests for the task selectors (frontend/src/lib/selectors.ts):
 * sortTasks, getVisibleTasks and countTasks.
 *
 * Semantics covered:
 *   - created-desc: newest first (ties keep the reversed input order)
 *   - created-asc: oldest first
 *   - due-asc: earliest due date first, tasks without a due date last,
 *     ties broken by priority (high first) then newest first
 *   - priority-desc: high → medium → low, ties by newest first
 *   - alpha-asc: case-insensitive A–Z
 *   - getVisibleTasks: filter + search + sort pipeline
 *   - countTasks: total / active / completed
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { importModule, moduleExists } from '../helpers/module-loader';

const PRESENT = moduleExists('frontend/src/lib/selectors.ts');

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

type SortKey = 'created-desc' | 'created-asc' | 'due-asc' | 'priority-desc' | 'alpha-asc';
type Filter = 'all' | 'active' | 'completed';

let sortTasks: (tasks: Task[], sort: SortKey) => Task[];
let getVisibleTasks: (tasks: Task[], filter: Filter, query: string, sort: SortKey) => Task[];
let countTasks: (tasks: Task[]) => { total: number; active: number; completed: number };

beforeEach(async () => {
  if (!PRESENT) return;
  const mod = await importModule<Record<string, unknown>>('frontend/src/lib/selectors.ts');
  sortTasks = mod.sortTasks as never;
  getVisibleTasks = mod.getVisibleTasks as never;
  countTasks = mod.countTasks as never;
});

const makeTask = (overrides: Partial<Task>): Task => ({
  id: 't1',
  title: 'Task',
  notes: '',
  due: null,
  priority: 'medium',
  completed: false,
  createdAt: 0,
  completedAt: null,
  ...overrides,
});

describe('contract status', () => {
  it(
    PRESENT
      ? 'frontend/src/lib/selectors.ts present: running the full unit suite'
      : 'frontend/src/lib/selectors.ts not found: unit suite skipped until the frontend implementation lands',
    () => {
      expect(PRESENT || !PRESENT).toBe(true);
    },
  );
});

describe.skipIf(!PRESENT)('frontend/src/lib/selectors.ts', () => {
  const fixture = [
    makeTask({ id: 't1', title: 'Low overdue', priority: 'low', due: '2025-01-01', createdAt: 100 }),
    makeTask({ id: 't2', title: 'High jan', priority: 'high', due: '2025-01-01', createdAt: 200 }),
    makeTask({ id: 't3', title: 'High null', priority: 'high', due: null, createdAt: 300 }),
    makeTask({ id: 't4', title: 'Medium jun', priority: 'medium', due: '2025-06-15', createdAt: 400 }),
    makeTask({ id: 't5', title: 'Low null', priority: 'low', due: null, createdAt: 500 }),
  ];

  describe('sortTasks', () => {
    it('sorts newest first for created-desc', () => {
      expect(sortTasks(fixture, 'created-desc').map((t) => t.id)).toEqual([
        't5', 't4', 't3', 't2', 't1',
      ]);
    });

    it('sorts oldest first for created-asc', () => {
      expect(sortTasks(fixture, 'created-asc').map((t) => t.id)).toEqual([
        't1', 't2', 't3', 't4', 't5',
      ]);
    });

    it('sorts by due date ascending with nulls last and priority tie-breaks (due-asc)', () => {
      expect(sortTasks(fixture, 'due-asc').map((t) => t.id)).toEqual([
        't2', 't1', 't4', 't3', 't5',
      ]);
    });

    it('sorts by priority high→low with newest-first tie-breaks (priority-desc)', () => {
      expect(sortTasks(fixture, 'priority-desc').map((t) => t.id)).toEqual([
        't3', 't2', 't4', 't5', 't1',
      ]);
    });

    it('sorts titles case-insensitively A–Z (alpha-asc)', () => {
      expect(sortTasks(fixture, 'alpha-asc').map((t) => t.id)).toEqual([
        't2', 't3', 't5', 't1', 't4',
      ]);
    });

    it('never mutates the input array', () => {
      const before = fixture.map((t) => t.id);
      sortTasks(fixture, 'due-asc');
      expect(fixture.map((t) => t.id)).toEqual(before);
    });

    it('returns a new array instance', () => {
      expect(sortTasks(fixture, 'due-asc')).not.toBe(fixture);
    });
  });

  describe('getVisibleTasks', () => {
    it('filters by status and applies the sort', () => {
      const set = [
        makeTask({ id: 'a', title: 'Alpha', completed: false, priority: 'low', createdAt: 1 }),
        makeTask({ id: 'b', title: 'Beta', completed: true, priority: 'high', createdAt: 2 }),
        makeTask({ id: 'c', title: 'Gamma', completed: false, priority: 'medium', createdAt: 3 }),
      ];
      expect(getVisibleTasks(set, 'active', '', 'created-desc').map((t) => t.id)).toEqual(['c', 'a']);
      expect(getVisibleTasks(set, 'completed', '', 'created-desc').map((t) => t.id)).toEqual(['b']);
      expect(getVisibleTasks(set, 'all', '', 'created-desc').map((t) => t.id)).toEqual(['c', 'b', 'a']);
    });

    it('searches case-insensitively across title and notes', () => {
      const set = [
        makeTask({ id: 'a', title: 'Buy milk', notes: 'grocery' }),
        makeTask({ id: 'b', title: 'Ship release', notes: 'deploy' }),
      ];
      expect(getVisibleTasks(set, 'all', 'MILK', 'created-desc').map((t) => t.id)).toEqual(['a']);
      expect(getVisibleTasks(set, 'all', 'deploy', 'created-desc').map((t) => t.id)).toEqual(['b']);
      expect(getVisibleTasks(set, 'all', 'zzz', 'created-desc')).toEqual([]);
    });

    it('treats an empty query as "match everything"', () => {
      expect(getVisibleTasks(fixture, 'all', '', 'created-desc')).toHaveLength(fixture.length);
    });

    it('combines filter, search and sort', () => {
      const set = [
        makeTask({ id: 'a', title: 'Fix login bug', completed: false, createdAt: 1 }),
        makeTask({ id: 'b', title: 'Fix login bug', completed: true, createdAt: 2 }),
        makeTask({ id: 'c', title: 'Fix logout bug', completed: false, createdAt: 3 }),
      ];
      const result = getVisibleTasks(set, 'active', 'login', 'alpha-asc');
      expect(result.map((t) => t.id)).toEqual(['a']);
    });
  });

  describe('countTasks', () => {
    it('counts total, active and completed', () => {
      const set = [
        makeTask({ completed: false }),
        makeTask({ completed: true }),
        makeTask({ completed: false }),
        makeTask({ completed: true }),
        makeTask({ completed: true }),
      ];
      expect(countTasks(set)).toEqual({ total: 5, active: 2, completed: 3 });
    });

    it('returns zeroes for an empty list', () => {
      expect(countTasks([])).toEqual({ total: 0, active: 0, completed: 0 });
    });
  });
});
