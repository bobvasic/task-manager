import type { Task } from '@/lib/types'

/** Parse `yyyy-mm-dd` as a local date (not UTC). */
export function parseDate(value: string): Date {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, (month ?? 1) - 1, day ?? 1)
}

function startOfToday(): Date {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth(), now.getDate())
}

/** Whole days from today to the given local date (negative = past). */
function daysFromToday(date: Date): number {
  const today = startOfToday()
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  return Math.round((target.getTime() - today.getTime()) / 86_400_000)
}

export type DueStatus = 'overdue' | 'today' | 'tomorrow' | 'upcoming' | 'none'

export function getDueStatus(task: Task): DueStatus {
  if (!task.due || task.completed) return 'none'
  const diff = daysFromToday(parseDate(task.due))
  if (diff < 0) return 'overdue'
  if (diff === 0) return 'today'
  if (diff === 1) return 'tomorrow'
  return 'upcoming'
}

/** "Today", "Tomorrow", "2 days overdue", "in 5 days" — with a fallback. */
export function formatDueRelative(due: string): string {
  const diff = daysFromToday(parseDate(due))
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  if (diff === -1) return 'Yesterday'
  if (diff < 0) return `${Math.abs(diff)} days overdue`
  return `in ${diff} days`
}

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
})

const shortDateFormatter = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
})

const headingDateFormatter = new Intl.DateTimeFormat(undefined, {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
})

export function formatFullDate(date: Date): string {
  return headingDateFormatter.format(date)
}

export function formatDate(epochMs: number): string {
  return dateFormatter.format(new Date(epochMs))
}

export function formatShortDate(epochMs: number): string {
  return shortDateFormatter.format(new Date(epochMs))
}

export function formatDueDate(due: string): string {
  return dateFormatter.format(parseDate(due))
}

export function formatDateTime(epochMs: number): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(epochMs))
}

/** Morning / afternoon / evening greeting for the hero card. */
export function greetingForHour(hour: number): string {
  if (hour < 5) return 'Working late'
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

/** "3 of 7 tasks completed" — varies when there is nothing to show. */
export function formatProgressLine(completed: number, total: number): string {
  if (total === 0) return 'No tasks yet — add one to get started'
  if (completed === total) return 'All tasks completed. Nicely done'
  if (completed === 0) return 'Nothing completed yet — you got this'
  return `${completed} of ${total} tasks completed`
}
