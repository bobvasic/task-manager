import type { Priority } from '@/lib/types'

export interface PriorityMeta {
  label: string
  /** Priority weight used for sorting (higher first). */
  weight: number
  /** Filled dot color. */
  dot: string
  /** Text color for the compact label. */
  text: string
  /** Tinted chip colors. */
  chip: string
  /** Selected state styling for the dialog picker. */
  picker: string
}

export const PRIORITY_META: Record<Priority, PriorityMeta> = {
  high: {
    label: 'High',
    weight: 3,
    dot: 'bg-rose-500',
    text: 'text-rose-600 dark:text-rose-400',
    chip: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
    picker:
      'peer-checked:border-rose-500/60 peer-checked:bg-rose-500/10 peer-checked:text-rose-600 dark:peer-checked:text-rose-400',
  },
  medium: {
    label: 'Medium',
    weight: 2,
    dot: 'bg-amber-500',
    text: 'text-amber-600 dark:text-amber-400',
    chip: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
    picker:
      'peer-checked:border-amber-500/60 peer-checked:bg-amber-500/10 peer-checked:text-amber-600 dark:peer-checked:text-amber-400',
  },
  low: {
    label: 'Low',
    weight: 1,
    dot: 'bg-emerald-500',
    text: 'text-emerald-600 dark:text-emerald-400',
    chip: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    picker:
      'peer-checked:border-emerald-500/60 peer-checked:bg-emerald-500/10 peer-checked:text-emerald-600 dark:peer-checked:text-emerald-400',
  },
}
