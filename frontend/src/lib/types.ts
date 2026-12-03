export const PRIORITIES = ['low', 'medium', 'high'] as const
export type Priority = (typeof PRIORITIES)[number]

export const FILTERS = ['all', 'active', 'completed'] as const
export type Filter = (typeof FILTERS)[number]

export const SORTS = [
  'created-desc',
  'created-asc',
  'due-asc',
  'priority-desc',
  'alpha-asc',
] as const
export type SortKey = (typeof SORTS)[number]

export interface Task {
  id: string
  title: string
  notes: string
  /** Due date as `yyyy-mm-dd` in local time, or null when no due date is set. */
  due: string | null
  priority: Priority
  completed: boolean
  /** Epoch milliseconds when the task was created. */
  createdAt: number
  /** Epoch milliseconds when the task was completed, or null. */
  completedAt: number | null
}

export type TaskInput = Pick<Task, 'title' | 'notes' | 'due' | 'priority'>

export type TaskPatch = Partial<TaskInput> & { completed?: boolean }
