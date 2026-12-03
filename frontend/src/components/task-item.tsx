import {
  CalendarDaysIcon,
  CheckCheckIcon,
  ClockIcon,
  PencilIcon,
  Trash2Icon,
} from 'lucide-react'

import { PriorityLabel } from '@/components/priority-label'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import {
  formatDateTime,
  formatDueDate,
  formatShortDate,
  getDueStatus,
} from '@/lib/format'
import type { Task } from '@/lib/types'
import { cn } from '@/lib/utils'

interface TaskItemProps {
  task: Task
  onToggle: (task: Task) => void
  onEdit: (task: Task) => void
  onDelete: (task: Task) => void
}

function DueChip({ task }: { task: Task }) {
  const status = getDueStatus(task)
  if (status === 'none' || !task.due) return null

  const styles: Record<Exclude<ReturnType<typeof getDueStatus>, 'none'>, string> = {
    overdue: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
    today: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
    tomorrow: 'bg-muted text-muted-foreground',
    upcoming: 'bg-muted text-muted-foreground',
  }

  const label: Record<keyof typeof styles, string> = {
    overdue: 'Overdue',
    today: 'Due today',
    tomorrow: 'Due tomorrow',
    upcoming: `Due ${formatDueDate(task.due)}`,
  }

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium',
        styles[status],
      )}
    >
      <CalendarDaysIcon className="size-3" aria-hidden="true" />
      {label[status]}
    </span>
  )
}

export function TaskItem({ task, onToggle, onEdit, onDelete }: TaskItemProps) {
  return (
    <li className="animate-in fade-in-0 slide-in-from-bottom-1 fill-mode-both duration-200">
      <Card
        size="sm"
        className={cn(
          'group/item py-0 transition-all duration-200 hover:-translate-y-px hover:shadow-lg hover:shadow-foreground/[0.04]',
          task.completed && 'bg-card/60',
        )}
      >
        <CardContent className="flex items-start gap-3 py-3">
          <Checkbox
            checked={task.completed}
            onCheckedChange={() => onToggle(task)}
            className="mt-0.5 size-5"
            aria-label={
              task.completed
                ? `Mark "${task.title}" as not completed`
                : `Mark "${task.title}" as completed`
            }
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onEdit(task)}
                className="min-w-0 truncate rounded-sm text-left text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring"
                title="Edit task"
              >
                <span
                  className={cn(
                    task.completed &&
                      'text-muted-foreground line-through decoration-muted-foreground/60',
                  )}
                >
                  {task.title}
                </span>
              </button>
              <PriorityLabel priority={task.priority} />
            </div>
            {task.notes && (
              <p
                className={cn(
                  'mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground',
                  task.completed &&
                    'line-through decoration-muted-foreground/40',
                )}
              >
                {task.notes}
              </p>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-muted-foreground">
              <DueChip task={task} />
              <span className="inline-flex items-center gap-1">
                <ClockIcon className="size-3" aria-hidden="true" />
                Added {formatShortDate(task.createdAt)}
              </span>
              {task.completed && task.completedAt && (
                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                  <CheckCheckIcon className="size-3" aria-hidden="true" />
                  Done {formatDateTime(task.completedAt)}
                </span>
              )}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-0.5 transition-opacity sm:opacity-0 sm:group-focus-within/item:opacity-100 sm:group-hover/item:opacity-100 sm:group-focus/item:opacity-100">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => onEdit(task)}
                  aria-label={`Edit "${task.title}"`}
                >
                  <PencilIcon aria-hidden="true" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Edit</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => onDelete(task)}
                  aria-label={`Delete "${task.title}"`}
                  className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2Icon aria-hidden="true" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Delete</TooltipContent>
            </Tooltip>
          </div>
        </CardContent>
      </Card>
    </li>
  )
}
