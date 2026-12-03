import type { Task, TaskInput, TaskPatch } from '@/lib/types'

/**
 * Storage-agnostic contract for task persistence.
 *
 * The app currently ships with {@link localTaskRepository} (localStorage) so it
 * runs fully offline. When the backend lands, implement this interface with an
 * HTTP client (see README.md for the expected REST contract) and pass it to
 * `useTasks(...)` — no component changes required.
 */
export interface TaskRepository {
  list(): Promise<Task[]>
  create(input: TaskInput): Promise<Task>
  update(id: string, patch: TaskPatch): Promise<Task>
  remove(id: string): Promise<void>
  /** Deletes every completed task and resolves with the remaining tasks. */
  removeCompleted(): Promise<Task[]>
}

const STORAGE_KEY = 'task-manager.tasks.v1'

function createId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID()
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function loadTasks(): Task[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as Task[]) : []
  } catch {
    // Corrupted or unreadable storage — start fresh rather than crashing.
    return []
  }
}

function saveTasks(tasks: Task[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks))
  } catch {
    // Storage may be unavailable (private mode, quota exceeded). The in-memory
    // state stays consistent for the session; persistence simply degrades.
  }
}

function patchCompletedAt(
  previous: Task,
  patch: TaskPatch,
): number | null {
  if (patch.completed === undefined) return previous.completedAt
  if (!patch.completed) return null
  // Only stamp a fresh completion time; re-saving a completed task keeps it.
  return previous.completed ? previous.completedAt : Date.now()
}

export const localTaskRepository: TaskRepository = {
  async list() {
    return loadTasks()
  },

  async create(input) {
    const tasks = loadTasks()
    const now = Date.now()
    const task: Task = {
      id: createId(),
      title: input.title.trim(),
      notes: input.notes.trim(),
      due: input.due || null,
      priority: input.priority,
      completed: false,
      createdAt: now,
      completedAt: null,
    }
    saveTasks([task, ...tasks])
    return task
  },

  async update(id, patch) {
    const tasks = loadTasks()
    const index = tasks.findIndex((task) => task.id === id)
    if (index === -1) throw new Error(`Task not found: ${id}`)

    const previous = tasks[index]
    const updated: Task = {
      ...previous,
      title: patch.title?.trim() ?? previous.title,
      notes: patch.notes?.trim() ?? previous.notes,
      due: patch.due === undefined ? previous.due : patch.due || null,
      priority: patch.priority ?? previous.priority,
      completed: patch.completed ?? previous.completed,
      completedAt: patchCompletedAt(previous, patch),
    }
    tasks[index] = updated
    saveTasks(tasks)
    return updated
  },

  async remove(id) {
    saveTasks(loadTasks().filter((task) => task.id !== id))
  },

  async removeCompleted() {
    const remaining = loadTasks().filter((task) => !task.completed)
    saveTasks(remaining)
    return remaining
  },
}
