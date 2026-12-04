/**
 * Pure query engine: filtering, searching, sorting and counting.
 *
 * No I/O and no mutation — these functions are trivially unit-testable and
 * safe to run in render code, workers or tests.
 */
import { TASK_PRIORITY_RANK } from './types';
import type { Task, TaskCounts, TaskQuery, TaskSortKey } from './types';

/** True when the task matches the given filter and search terms. */
export function matchesQuery(task: Task, query: TaskQuery): boolean {
  const { filter = 'all', search } = query;

  if (filter === 'active' && task.completed) return false;
  if (filter === 'completed' && !task.completed) return false;

  if (search !== undefined && search.trim() !== '') {
    const needle = search.trim().toLocaleLowerCase();
    if (
      !task.title.toLocaleLowerCase().includes(needle) &&
      !task.notes.toLocaleLowerCase().includes(needle)
    ) {
      return false;
    }
  }

  return true;
}

/** Total order over tasks. Ties always break by newest created, then by id. */
export function compareTasks(
  a: Task,
  b: Task,
  sort: TaskSortKey = 'created-desc',
): number {
  switch (sort) {
    case 'created-desc':
      return byCreatedDesc(a, b);
    case 'due-asc':
      return compareDueAsc(a, b);
    case 'priority-desc': {
      const byPriority =
        TASK_PRIORITY_RANK[b.priority] - TASK_PRIORITY_RANK[a.priority];
      return byPriority !== 0 ? byPriority : byCreatedDesc(a, b);
    }
    case 'alpha-asc': {
      const byTitle = a.title.localeCompare(b.title, undefined, {
        sensitivity: 'base',
      });
      return byTitle !== 0 ? byTitle : byCreatedDesc(a, b);
    }
    default:
      // Unknown sort key (e.g. tampered UI state or a stale build):
      // degrade to the default ordering instead of breaking the sort.
      return byCreatedDesc(a, b);
  }
}

function byCreatedDesc(a: Task, b: Task): number {
  const byTime = b.createdAt - a.createdAt;
  if (byTime !== 0) return byTime;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

function compareDueAsc(a: Task, b: Task): number {
  if (a.due === null && b.due === null) return byCreatedDesc(a, b);
  if (a.due === null) return 1; // undated tasks sort last
  if (b.due === null) return -1;
  const byDue = a.due < b.due ? -1 : a.due > b.due ? 1 : 0;
  return byDue !== 0 ? byDue : byCreatedDesc(a, b);
}

/** Filters, searches and sorts without mutating the input array. */
export function queryTasks(
  tasks: readonly Task[],
  query: TaskQuery = {},
): Task[] {
  return tasks
    .filter((task) => matchesQuery(task, query))
    .sort((a, b) => compareTasks(a, b, query.sort));
}

/** Counts tasks per status bucket in a single pass. */
export function countTasks(tasks: readonly Task[]): TaskCounts {
  let active = 0;
  let completed = 0;
  for (const task of tasks) {
    if (task.completed) completed += 1;
    else active += 1;
  }
  return { all: tasks.length, active, completed };
}
