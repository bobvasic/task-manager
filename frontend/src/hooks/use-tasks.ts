import { useCallback, useEffect, useRef, useState } from 'react'
import { localTaskRepository, type TaskRepository } from '@/lib/tasks'
import type { Task, TaskInput, TaskPatch } from '@/lib/types'

export interface UseTasksResult {
  tasks: Task[]
  /** True until the first `list()` call settles. */
  loading: boolean
  error: string | null
  create: (input: TaskInput) => Promise<Task>
  update: (id: string, patch: TaskPatch) => Promise<Task>
  remove: (id: string) => Promise<void>
  clearCompleted: () => Promise<number>
}

/**
 * Task state backed by a repository. Defaults to the localStorage
 * implementation; swap in an HTTP-backed repository once the backend lands.
 */
export function useTasks(
  repository: TaskRepository = localTaskRepository,
): UseTasksResult {
  const [tasks, setTasks] = useState<Task[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Keep a stable reference so a caller-created repository instance does not
  // retrigger the initial load on every render.
  const repositoryRef = useRef(repository)

  // Refs must not be written during render; sync the latest repository in an
  // effect instead.
  useEffect(() => {
    repositoryRef.current = repository
  }, [repository])

  useEffect(() => {
    let cancelled = false
    repositoryRef.current
      .list()
      .then((items) => {
        if (!cancelled) setTasks(items)
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : 'Failed to load your tasks',
          )
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const create = useCallback(async (input: TaskInput) => {
    const task = await repositoryRef.current.create(input)
    setTasks((prev) => [task, ...prev])
    return task
  }, [])

  const update = useCallback(async (id: string, patch: TaskPatch) => {
    const updated = await repositoryRef.current.update(id, patch)
    setTasks((prev) => prev.map((task) => (task.id === id ? updated : task)))
    return updated
  }, [])

  const remove = useCallback(async (id: string) => {
    await repositoryRef.current.remove(id)
    setTasks((prev) => prev.filter((task) => task.id !== id))
  }, [])

  const clearCompleted = useCallback(async () => {
    const remaining = await repositoryRef.current.removeCompleted()
    setTasks(remaining)
    return remaining.length
  }, [])

  return { tasks, loading, error, create, update, remove, clearCompleted }
}
