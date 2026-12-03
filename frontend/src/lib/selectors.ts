import { PRIORITY_META } from '@/lib/priority'
import type { Filter, SortKey, Task } from '@/lib/types'

function matchesQuery(task: Task, query: string): boolean {
  if (!query) return true
  const needle = query.toLowerCase()
  return (
    task.title.toLowerCase().includes(needle) ||
    task.notes.toLowerCase().includes(needle)
  )
}

function matchesFilter(task: Task, filter: Filter): boolean {
  switch (filter) {
    case 'active':
      return !task.completed
    case 'completed':
      return task.completed
    case 'all':
      return true
  }
}

const collator = new Intl.Collator(undefined, {
  sensitivity: 'base',
  numeric: true,
})

function compareByDue(a: Task, b: Task): number {
  if (a.due === null && b.due === null) return 0
  if (a.due === null) return 1
  if (b.due === null) return -1
  return a.due.localeCompare(b.due)
}

function compareByCreated(a: Task, b: Task): number {
  return a.createdAt - b.createdAt
}

function compareByPriority(a: Task, b: Task): number {
  const diff =
    PRIORITY_META[b.priority].weight - PRIORITY_META[a.priority].weight
  return diff !== 0 ? diff : compareByCreated(b, a)
}

export function sortTasks(tasks: Task[], sort: SortKey): Task[] {
  const copy = [...tasks]
  switch (sort) {
    case 'created-desc':
      return copy.sort(compareByCreated).reverse()
    case 'created-asc':
      return copy.sort(compareByCreated)
    case 'due-asc':
      return copy.sort((a, b) => compareByDue(a, b) || compareByPriority(a, b))
    case 'priority-desc':
      return copy.sort(compareByPriority)
    case 'alpha-asc':
      return copy.sort((a, b) => collator.compare(a.title, b.title))
  }
}

export function getVisibleTasks(
  tasks: Task[],
  filter: Filter,
  query: string,
  sort: SortKey,
): Task[] {
  return sortTasks(
    tasks.filter(
      (task) => matchesFilter(task, filter) && matchesQuery(task, query),
    ),
    sort,
  )
}

export function countTasks(tasks: Task[]): {
  total: number
  active: number
  completed: number
} {
  return {
    total: tasks.length,
    active: tasks.filter((task) => !task.completed).length,
    completed: tasks.filter((task) => task.completed).length,
  }
}
