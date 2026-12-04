/**
 * Small shared helpers for the UI test suites.
 *
 * The helpers accept anything exposing `getByRole` (Testing Library's
 * `screen` or a render result), so both work interchangeably.
 */
import userEvent from '@testing-library/user-event';

export interface Queryable {
  getByRole: (role: string, options?: { name?: RegExp | string }) => HTMLElement;
  queryByRole: (role: string, options?: { name?: RegExp | string }) => HTMLElement | null;
}

/**
 * user-event with the pointer-events check disabled: jsdom has no real
 * layout/CSS, so computed `pointer-events` values are meaningless, and
 * Radix layers (Dialog/AlertDialog/Select) temporarily freeze the <body>
 * with `pointer-events: none` during entrance animations, which makes the
 * check fail intermittently.
 */
export function setupUser() {
  return userEvent.setup({ pointerEventsCheck: 0 });
}

/**
 * The task list is a `<ul aria-label="Task list">`; each task is one
 * `<li>` inside it (see TESTING.md). Returns the visible task rows in
 * DOM order. When no list is mounted (empty state), returns [].
 */
export function taskRows(render: Queryable): HTMLElement[] {
  const list = render.queryByRole('list', { name: /task list/i });
  return list ? Array.from(list.querySelectorAll('li')) : [];
}

/** Titles of the visible tasks, in DOM order. */
export function visibleTaskTitles(render: Queryable): string[] {
  return taskRows(render).map((row) => row.textContent ?? '');
}

export function rowContaining(render: Queryable, text: string): HTMLElement {
  const row = taskRows(render).find((item) => item.textContent?.includes(text));
  if (!row) {
    throw new Error(`No task row containing "${text}"`);
  }
  return row;
}

/**
 * A tab/filter is "selected" when it exposes `aria-selected="true"`
 * (native tabs) or `data-state="active"` (shadcn/Radix tabs). This
 * helper accepts either, so both implementations satisfy the contract.
 */
export function isSelected(element: HTMLElement): boolean {
  return (
    element.getAttribute('aria-selected') === 'true' ||
    element.getAttribute('data-state') === 'active'
  );
}

/** The three filter tabs, in order: All, Active, Completed. */
export function filterTabs(render: Queryable): {
  all: HTMLElement;
  active: HTMLElement;
  completed: HTMLElement;
} {
  return {
    all: render.getByRole('tab', { name: /all/i }),
    active: render.getByRole('tab', { name: /active/i }),
    completed: render.getByRole('tab', { name: /completed/i }),
  };
}
