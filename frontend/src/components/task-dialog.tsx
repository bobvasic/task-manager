import { useRef, useState, type FormEvent, type RefObject } from 'react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { PRIORITY_META } from '@/lib/priority'
import { PRIORITIES, type Priority, type Task, type TaskInput } from '@/lib/types'
import { cn } from '@/lib/utils'

interface TaskDialogProps {
  open: boolean
  task: Task | null
  onOpenChange: (open: boolean) => void
  onSubmit: (input: TaskInput, id?: string) => void
}

interface TaskFormProps {
  task: Task | null
  inputRef: RefObject<HTMLInputElement | null>
  onSubmit: (input: TaskInput, id?: string) => void
}

/**
 * Form body, remounted (via `key` in TaskDialog) every time the dialog opens
 * so its state always starts from the task being created/edited — no reset
 * effect required.
 */
function TaskForm({ task, inputRef, onSubmit }: TaskFormProps) {
  const [title, setTitle] = useState(task?.title ?? '')
  const [notes, setNotes] = useState(task?.notes ?? '')
  const [due, setDue] = useState(task?.due ?? '')
  const [priority, setPriority] = useState<Priority>(task?.priority ?? 'medium')
  const [titleError, setTitleError] = useState(false)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmedTitle = title.trim()
    if (!trimmedTitle) {
      setTitleError(true)
      inputRef.current?.focus()
      return
    }
    onSubmit(
      { title: trimmedTitle, notes: notes.trim(), due: due || null, priority },
      task?.id,
    )
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="grid gap-4">
      <div className="grid gap-1.5">
        <Label htmlFor="task-title">
          Title <span aria-hidden="true">*</span>
        </Label>
        <Input
          ref={inputRef}
          id="task-title"
          value={title}
          onChange={(event) => {
            setTitle(event.target.value)
            if (titleError && event.target.value.trim()) {
              setTitleError(false)
            }
          }}
          maxLength={200}
          placeholder="e.g. Review pull request"
          autoComplete="off"
          aria-invalid={titleError || undefined}
          aria-describedby={titleError ? 'task-title-error' : undefined}
        />
        {titleError && (
          <p
            id="task-title-error"
            role="alert"
            className="text-xs font-medium text-destructive"
          >
            Title is required.
          </p>
        )}
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="task-notes">
          Notes{' '}
          <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Textarea
          id="task-notes"
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          rows={3}
          maxLength={2000}
          placeholder="Add details…"
          className="resize-none"
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="task-due">
            Due date{' '}
            <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>
          <Input
            id="task-due"
            type="date"
            value={due}
            onChange={(event) => setDue(event.target.value)}
          />
        </div>

        <fieldset className="grid content-start gap-1.5">
          <legend className="mb-1 text-sm leading-none font-medium">
            Priority
          </legend>
          <div className="grid grid-cols-3 gap-1 rounded-lg border border-input bg-muted/50 p-1">
            {PRIORITIES.map((item) => (
              <label key={item} className="cursor-pointer">
                <input
                  type="radio"
                  name="priority"
                  value={item}
                  checked={priority === item}
                  onChange={() => setPriority(item)}
                  className="peer sr-only"
                />
                <span
                  className={cn(
                    'flex h-8 items-center justify-center gap-1.5 rounded-md border border-transparent text-xs font-medium text-muted-foreground transition-colors select-none',
                    'peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-1 peer-focus-visible:ring-offset-background',
                    PRIORITY_META[item].picker,
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'size-1.5 rounded-full',
                      PRIORITY_META[item].dot,
                    )}
                  />
                  {PRIORITY_META[item].label}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit">{task ? 'Save changes' : 'Add task'}</Button>
      </DialogFooter>
    </form>
  )
}

export function TaskDialog({
  open,
  task,
  onOpenChange,
  onSubmit,
}: TaskDialogProps) {
  const titleRef = useRef<HTMLInputElement>(null)
  const editing = task !== null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-md"
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          titleRef.current?.focus()
        }}
      >
        <DialogHeader>
          <DialogTitle>{editing ? 'Edit task' : 'New task'}</DialogTitle>
          <DialogDescription>
            {editing
              ? 'Update the details of this task.'
              : 'Add a task to your list.'}
          </DialogDescription>
        </DialogHeader>

        <TaskForm
          key={open ? (task?.id ?? 'new') : 'closed'}
          task={open ? task : null}
          inputRef={titleRef}
          onSubmit={onSubmit}
        />
      </DialogContent>
    </Dialog>
  )
}
