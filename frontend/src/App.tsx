import { useMemo, useState } from 'react'
import { CheckCheckIcon, CircleAlertIcon, PlusIcon, SparklesIcon } from 'lucide-react'
import { toast } from 'sonner'

import { DeleteTaskDialog } from '@/components/delete-task-dialog'
import { ProgressRing } from '@/components/progress-ring'
import { TaskDialog } from '@/components/task-dialog'
import { TaskList } from '@/components/task-list'
import { ThemeToggle } from '@/components/theme-toggle'
import { Toolbar } from '@/components/toolbar'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useTasks } from '@/hooks/use-tasks'
import {
  formatFullDate,
  formatProgressLine,
  greetingForHour,
} from '@/lib/format'
import { countTasks, getVisibleTasks } from '@/lib/selectors'
import type { Filter, SortKey, Task, TaskInput } from '@/lib/types'

function BackgroundDecor() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      <div className="absolute -top-40 left-1/2 size-[42rem] -translate-x-1/2 rounded-full bg-indigo-500/[0.08] blur-3xl dark:bg-indigo-500/[0.13]" />
      <div className="absolute top-40 -left-40 size-96 rounded-full bg-violet-500/[0.07] blur-3xl dark:bg-violet-500/[0.11]" />
      <div className="absolute top-1/3 -right-40 size-96 rounded-full bg-sky-500/[0.07] blur-3xl dark:bg-sky-500/[0.09]" />
    </div>
  )
}

export default function App() {
  const { tasks, loading, error, create, update, remove, clearCompleted } =
    useTasks()

  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<SortKey>('created-desc')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Task | null>(null)
  // Snapshot of "now" taken on mount; keeps the greeting/date stable without
  // calling impure functions directly during render.
  const [today] = useState(() => new Date())

  const counts = useMemo(() => countTasks(tasks), [tasks])
  const visibleTasks = useMemo(
    () => getVisibleTasks(tasks, filter, query.trim(), sort),
    [tasks, filter, query, sort],
  )
  const completedPercent =
    counts.total === 0
      ? 0
      : Math.round((counts.completed / counts.total) * 100)

  const handleAddTask = () => {
    setEditingTask(null)
    setDialogOpen(true)
  }

  const handleEditTask = (task: Task) => {
    setEditingTask(task)
    setDialogOpen(true)
  }

  const handleDialogOpenChange = (open: boolean) => {
    setDialogOpen(open)
    if (!open) setEditingTask(null)
  }

  const handleDialogSubmit = (input: TaskInput, id?: string) => {
    const request = id ? update(id, input) : create(input)
    void request
      .then((saved) => {
        toast.success(id ? 'Task updated' : 'Task added', {
          description: saved.title,
        })
      })
      .catch(() =>
        toast.error(id ? 'Could not update the task' : 'Could not add the task'),
      )
    setDialogOpen(false)
  }

  const handleToggle = (task: Task) => {
    const completed = !task.completed
    void update(task.id, { completed })
      .then((saved) => {
        if (completed) {
          toast.success('Nice work — task completed', {
            description: saved.title,
          })
        }
      })
      .catch(() => toast.error('Could not update the task'))
  }

  const handleConfirmDelete = () => {
    const task = pendingDelete
    setPendingDelete(null)
    if (!task) return
    void remove(task.id)
      .then(() => toast('Task deleted', { description: task.title }))
      .catch(() => toast.error('Could not delete the task'))
  }

  const handleClearCompleted = () => {
    const removed = counts.completed
    void clearCompleted()
      .then(() =>
        toast.success('Completed tasks cleared', {
          description: `${removed} task${removed === 1 ? '' : 's'} removed`,
        }),
      )
      .catch(() => toast.error('Could not clear completed tasks'))
  }

  return (
    <TooltipProvider>
      <div className="relative min-h-dvh">
        <BackgroundDecor />

        <div className="relative mx-auto w-full max-w-2xl px-4 pt-10 pb-16 sm:px-6">
          {/* Header */}
          <header className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/30 ring-1 ring-black/5 dark:ring-white/10">
                <CheckCheckIcon className="size-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h1 className="font-heading text-xl font-semibold tracking-tight">
                  Tasks
                </h1>
                <p className="truncate text-xs text-muted-foreground">
                  {formatFullDate(today)}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <ThemeToggle />
              <Button onClick={handleAddTask} className="shadow-sm">
                <PlusIcon aria-hidden="true" />
                New task
              </Button>
            </div>
          </header>

          {/* Progress hero */}
          <Card className="relative mt-6 overflow-hidden">
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-indigo-500/[0.07] via-transparent to-violet-500/[0.07]"
            />
            <CardContent className="relative flex items-center justify-between gap-4 py-4">
              <div className="min-w-0">
                <p className="font-heading text-lg font-semibold tracking-tight">
                  {greetingForHour(today.getHours())}
                </p>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {formatProgressLine(counts.completed, counts.total)}
                </p>
                {counts.total > 0 && (
                  <Progress
                    value={completedPercent}
                    aria-label="Completion progress"
                    className="mt-3 h-1.5 w-full max-w-56 [&_[data-slot=progress-indicator]]:bg-gradient-to-r [&_[data-slot=progress-indicator]]:from-indigo-500 [&_[data-slot=progress-indicator]]:to-violet-500"
                  />
                )}
              </div>
              {counts.total > 0 ? (
                <ProgressRing value={completedPercent} />
              ) : (
                <div className="grid size-14 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
                  <SparklesIcon className="size-5" aria-hidden="true" />
                </div>
              )}
            </CardContent>
          </Card>

          {/* Filters + controls */}
          <div className="mt-6">
            <Toolbar
              filter={filter}
              onFilterChange={setFilter}
              query={query}
              onQueryChange={setQuery}
              sort={sort}
              onSortChange={setSort}
              counts={counts}
              onClearCompleted={handleClearCompleted}
            />
          </div>

          {/* Task list */}
          <main className="mt-4">
            {error && (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-destructive"
              >
                <CircleAlertIcon
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                {error}
              </div>
            )}
            <TaskList
              tasks={visibleTasks}
              loading={loading}
              filter={filter}
              hasQuery={query.trim().length > 0}
              hasAnyTasks={tasks.length > 0}
              onToggle={handleToggle}
              onEdit={handleEditTask}
              onDelete={setPendingDelete}
              onAddTask={handleAddTask}
            />
          </main>

          {/* Footer */}
          <footer className="mt-12 flex flex-col items-center justify-between gap-1 border-t border-foreground/[0.06] pt-5 text-xs text-muted-foreground sm:flex-row">
            <span className="tabular-nums">
              {counts.total} task{counts.total === 1 ? '' : 's'}
              {counts.active > 0 ? ` · ${counts.active} active` : ''}
            </span>
            <span>Data is stored locally in your browser</span>
          </footer>
        </div>

        <TaskDialog
          open={dialogOpen}
          task={editingTask}
          onOpenChange={handleDialogOpenChange}
          onSubmit={handleDialogSubmit}
        />
        <DeleteTaskDialog
          task={pendingDelete}
          onOpenChange={(open) => {
            if (!open) setPendingDelete(null)
          }}
          onConfirm={handleConfirmDelete}
        />
        <Toaster position="bottom-right" closeButton />
      </div>
    </TooltipProvider>
  )
}
