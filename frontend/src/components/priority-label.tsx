import { PRIORITY_META } from '@/lib/priority'
import type { Priority } from '@/lib/types'

/** Compact priority badge: colored dot + label. */
export function PriorityLabel({ priority }: { priority: Priority }) {
  const meta = PRIORITY_META[priority]
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-medium ${meta.text}`}
    >
      <span
        aria-hidden="true"
        className={`size-1.5 shrink-0 rounded-full ${meta.dot}`}
      />
      {meta.label}
    </span>
  )
}
