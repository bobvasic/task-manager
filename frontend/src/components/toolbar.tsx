import { SearchIcon, Trash2Icon, XIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { FILTERS, SORTS, type Filter, type SortKey } from '@/lib/types'

interface ToolbarProps {
  filter: Filter
  onFilterChange: (filter: Filter) => void
  query: string
  onQueryChange: (query: string) => void
  sort: SortKey
  onSortChange: (sort: SortKey) => void
  counts: { total: number; active: number; completed: number }
  onClearCompleted: () => void
}

const FILTER_LABELS: Record<Filter, string> = {
  all: 'All',
  active: 'Active',
  completed: 'Completed',
}

const countFor = (counts: ToolbarProps['counts'], filter: Filter) =>
  filter === 'all' ? counts.total : counts[filter]

const SORT_LABELS: Record<SortKey, string> = {
  'created-desc': 'Newest first',
  'created-asc': 'Oldest first',
  'due-asc': 'Due date',
  'priority-desc': 'Priority',
  'alpha-asc': 'Title A–Z',
}

function CountPill({ count }: { count: number }) {
  return (
    <span className="ml-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-foreground/10 px-1 text-[0.65rem] font-medium tabular-nums text-muted-foreground">
      {count}
    </span>
  )
}

export function Toolbar({
  filter,
  onFilterChange,
  query,
  onQueryChange,
  sort,
  onSortChange,
  counts,
  onClearCompleted,
}: ToolbarProps) {
  return (
    <div className="sticky top-0 z-20 -mx-4 border-b border-foreground/[0.06] bg-background/80 px-4 py-3 backdrop-blur-md sm:-mx-6 sm:px-6">
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <Tabs
          value={filter}
          onValueChange={(value) => onFilterChange(value as Filter)}
        >
          <TabsList aria-label="Filter tasks by status">
            {FILTERS.map((item) => (
              <TabsTrigger key={item} value={item}>
                {FILTER_LABELS[item]}
                <CountPill count={countFor(counts, item)} />
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1 sm:w-52 sm:flex-none">
            <SearchIcon
              className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              placeholder="Search tasks…"
              aria-label="Search tasks"
              className="h-8 pl-8 pr-7"
            />
            {query && (
              <button
                type="button"
                onClick={() => onQueryChange('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-sm p-0.5 text-muted-foreground transition-colors hover:text-foreground"
              >
                <XIcon className="size-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <Select
            value={sort}
            onValueChange={(value) => onSortChange(value as SortKey)}
          >
            <SelectTrigger
              className="h-8 min-w-32"
              aria-label="Sort tasks"
            >
              <SelectValue placeholder="Sort by" />
            </SelectTrigger>
            <SelectContent>
              {SORTS.map((item) => (
                <SelectItem key={item} value={item}>
                  {SORT_LABELS[item]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            variant="ghost"
            size="sm"
            onClick={onClearCompleted}
            disabled={counts.completed === 0}
            className="text-muted-foreground hover:text-destructive"
          >
            <Trash2Icon aria-hidden="true" />
            Clear completed
          </Button>
        </div>
      </div>
    </div>
  )
}
