import { Card, CardContent } from '@/components/ui/card'
import { EmptyState } from '@/components/empty-state'
import { TaskItem } from '@/components/task-item'
import type { Filter, Task } from '@/lib/types'

interface TaskListProps {
  tasks: Task[]
  loading: boolean
  filter: Filter
  hasQuery: boolean
  hasAnyTasks: boolean
  onToggle: (task: Task) => void
  onEdit: (task: Task) => void
  onDelete: (task: Task) => void
  onAddTask: () => void
}

function TaskListSkeleton() {
  return (
    <ul className="space-y-2" aria-hidden="true">
      {[0, 1, 2].map((index) => (
        <li key={index}>
          <Card size="sm" className="py-0">
            <CardContent className="flex items-start gap-3 py-3">
              <div className="mt-0.5 size-5 shrink-0 animate-pulse rounded-[4px] bg-muted" />
              <div className="flex-1 space-y-2 py-0.5">
                <div className="h-3.5 w-1/3 animate-pulse rounded-full bg-muted" />
                <div className="h-3 w-2/3 animate-pulse rounded-full bg-muted" />
              </div>
            </CardContent>
          </Card>
        </li>
      ))}
    </ul>
  )
}

export function TaskList({
  tasks,
  loading,
  filter,
  hasQuery,
  hasAnyTasks,
  onToggle,
  onEdit,
  onDelete,
  onAddTask,
}: TaskListProps) {
  if (loading) {
    return <TaskListSkeleton />
  }

  if (tasks.length === 0) {
    return (
      <EmptyState
        filter={filter}
        hasQuery={hasQuery}
        hasAnyTasks={hasAnyTasks}
        onAddTask={onAddTask}
      />
    )
  }

  return (
    <ul className="space-y-2" aria-label="Task list">
      {tasks.map((task) => (
        <TaskItem
          key={task.id}
          task={task}
          onToggle={onToggle}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      ))}
    </ul>
  )
}
