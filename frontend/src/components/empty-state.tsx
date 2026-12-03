import {
  CheckCircle2Icon,
  ClipboardListIcon,
  PartyPopperIcon,
  PlusIcon,
  SearchXIcon,
  SparklesIcon,
  type LucideIcon,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import type { Filter } from '@/lib/types'

interface EmptyStateProps {
  filter: Filter
  hasQuery: boolean
  hasAnyTasks: boolean
  onAddTask: () => void
}

interface Copy {
  icon: LucideIcon
  title: string
  text: string
}

function resolveCopy({
  filter,
  hasQuery,
  hasAnyTasks,
}: Pick<EmptyStateProps, 'filter' | 'hasQuery' | 'hasAnyTasks'>): Copy {
  if (hasQuery) {
    return {
      icon: SearchXIcon,
      title: 'No matching tasks',
      text: 'Nothing matches your current search. Try different keywords.',
    }
  }
  switch (filter) {
    case 'active':
      return {
        icon: PartyPopperIcon,
        title: 'All caught up',
        text: 'No active tasks on your plate. Enjoy the calm.',
      }
    case 'completed':
      return {
        icon: CheckCircle2Icon,
        title: 'Nothing completed yet',
        text: 'Check off a task to see it here.',
      }
    case 'all':
      return hasAnyTasks
        ? {
            icon: SearchXIcon,
            title: 'Nothing here',
            text: 'Try a different filter or search.',
          }
        : {
            icon: ClipboardListIcon,
            title: 'No tasks yet',
            text: 'Add your first task to get started.',
          }
  }
}

export function EmptyState({
  filter,
  hasQuery,
  hasAnyTasks,
  onAddTask,
}: EmptyStateProps) {
  const { icon: Icon, title, text } = resolveCopy({
    filter,
    hasQuery,
    hasAnyTasks,
  })
  const showCta = !hasQuery && filter === 'all' && !hasAnyTasks

  return (
    <div className="flex flex-col items-center gap-5 rounded-xl border border-dashed border-foreground/15 bg-card/40 px-6 py-14 text-center animate-in fade-in-0 duration-300">
      <div className="relative">
        <div
          aria-hidden="true"
          className="absolute -inset-5 rounded-full bg-gradient-to-br from-indigo-500/15 to-violet-500/15 blur-xl"
        />
        <div className="relative grid size-16 place-items-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/30 ring-1 ring-black/5 dark:ring-white/10">
          <Icon className="size-7" aria-hidden="true" />
        </div>
        <span
          aria-hidden="true"
          className="absolute -top-1.5 -right-1.5 grid size-6 place-items-center rounded-full bg-background ring-1 ring-foreground/10"
        >
          <SparklesIcon className="size-3 text-indigo-500" />
        </span>
      </div>
      <div className="space-y-1.5">
        <p className="font-heading text-base font-medium">{title}</p>
        <p className="mx-auto max-w-xs text-sm text-muted-foreground">{text}</p>
      </div>
      {showCta && (
        <Button onClick={onAddTask}>
          <PlusIcon aria-hidden="true" />
          Add your first task
        </Button>
      )}
    </div>
  )
}
