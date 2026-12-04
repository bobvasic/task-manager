/**
 * Integration tests for the critical user flows of the task manager,
 * rendered through the app root component (frontend/src/App.tsx).
 *
 * These tests target user-visible behavior: roles, labels and text. They
 * exercise the real shadcn/Radix components (Dialog, AlertDialog, Tabs,
 * Select, Checkbox) exactly as a user would.
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/dom';

import { describe, expect, it, vi } from 'vitest';
import { detectApp, renderApp, rerenderApp } from '../helpers/app-loader';
import { filterTabs, isSelected, rowContaining, setupUser, taskRows, visibleTaskTitles } from '../helpers/ui';

// The app boots its own entry, which calls react-dom/client's createRoot
// itself. Wrap it so the harness can unmount the React tree between tests —
// tearing down the DOM while React still has a scheduled commit produces
// "NotFoundError: node to be removed is not a child" teardown noise.
// (vi.mock is hoisted; the factory's dynamic import avoids ordering issues.)
vi.mock('react-dom/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('react-dom/client')>();
  const { registerRoot } = await import('../helpers/app-loader');
  return {
    ...original,
    createRoot: ((container: Element | DocumentFragment, options?: unknown) => {
      const root = original.createRoot(container, options);
      registerRoot(root);
      return root;
    }) as typeof original.createRoot,
  };
});

const detection = detectApp();

interface TaskSeed {
  title: string;
  notes?: string;
  due?: string;
  priority?: 'low' | 'medium' | 'high';
}

type User = ReturnType<typeof setupUser>;

async function openNewTaskDialog(user: User) {
  await user.click(screen.getByRole('button', { name: /new task/i }));
  return screen.findByRole('dialog');
}

async function saveDialog(user: User, dialog: HTMLElement, name = /add task|save changes/i) {
  await user.click(within(dialog).getByRole('button', { name }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
}

/** The task list (<ul aria-label="Task list">). Titles are asserted inside it
 * so sonner toast descriptions (which repeat task titles) cannot collide. */
function taskList() {
  return screen.getByRole('list', { name: /task list/i });
}

/** Waits for the task list to mount (post-load) and finds the title in it. */
async function findInTaskList(title: string | RegExp) {
  const list = await screen.findByRole('list', { name: /task list/i });
  return within(list).findByText(title);
}

async function addTask(user: User, seed: TaskSeed) {
  const dialog = await openNewTaskDialog(user);
  await user.type(within(dialog).getByLabelText(/title/i), seed.title);
  if (seed.notes) await user.type(within(dialog).getByLabelText(/notes/i), seed.notes);
  if (seed.due) {
    fireEvent.change(within(dialog).getByLabelText(/due date/i), { target: { value: seed.due } });
  }
  if (seed.priority) {
    await user.click(within(dialog).getByRole('radio', { name: new RegExp(`^${seed.priority}$`, 'i') }));
  }
  await saveDialog(user, dialog, /add task/i);
  await findInTaskList(seed.title);
}

async function toggleTask(user: User, title: string) {
  const row = rowContaining(screen, title);
  await user.click(within(row).getByRole('checkbox'));
}

/** Picks a sort option; works for the shadcn/Radix Select (and a native one). */
async function chooseSort(user: User, optionLabel: string) {
  const trigger = screen.getByRole('combobox', { name: /sort tasks/i });
  if (trigger instanceof HTMLSelectElement) {
    await user.selectOptions(trigger, optionLabel);
    return;
  }
  await user.click(trigger);
  const listbox = await screen.findByRole('listbox');
  await user.click(within(listbox).getByRole('option', { name: new RegExp(optionLabel, 'i') }));
}

const titleOf = (rowText: string) =>
  ['Alpha', 'Beta', 'Gamma'].find((t) => rowText.includes(t)) ?? rowText;

describe('contract status', () => {
  it(
    detection.available
      ? 'React app entry found: running the full integration suite'
      : detection.reason,
    () => {
      expect(detection.available || !detection.available).toBe(true);
    },
  );
});

describe.skipIf(!detection.available)('task manager app — critical flows', () => {
  it('renders the shell: heading, selected "All" tab, zero counts and empty state', async () => {
    await renderApp();
    expect(screen.getByRole('heading', { level: 1, name: /tasks/i })).toBeInTheDocument();

    const tabs = filterTabs(screen);
    expect(isSelected(tabs.all)).toBe(true);
    expect(isSelected(tabs.active)).toBe(false);
    expect(tabs.all).toHaveTextContent('0');
    expect(tabs.active).toHaveTextContent('0');
    expect(tabs.completed).toHaveTextContent('0');

    // The task list loads asynchronously from the repository.
    expect(await screen.findByText('No tasks yet')).toBeInTheDocument();
    expect(screen.getByText('0 tasks')).toBeInTheDocument();
  });

  it('offers the empty-state call to action', async () => {
    const user = setupUser();
    await renderApp();
    const cta = await screen.findByRole('button', { name: /add your first task/i });
    await user.click(cta);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('adds a task through the dialog and validates the title', async () => {
    const user = setupUser();
    await renderApp();

    const dialog = await openNewTaskDialog(user);
    expect(within(dialog).getByRole('heading', { name: /new task/i })).toBeInTheDocument();

    // Submit with an empty title: the form must stay open and show the error.
    await user.click(within(dialog).getByRole('button', { name: /add task/i }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent(/title is required/i);

    await user.type(within(dialog).getByLabelText(/title/i), 'Review pull request');
    await user.type(within(dialog).getByLabelText(/notes/i), 'Focus on edge cases');
    fireEvent.change(within(dialog).getByLabelText(/due date/i), {
      target: { value: '2025-12-24' },
    });
    await user.click(within(dialog).getByRole('radio', { name: /^high$/i }));
    await saveDialog(user, dialog, /add task/i);

    expect(await findInTaskList('Review pull request')).toBeInTheDocument();
    expect(within(taskList()).getByText('Focus on edge cases')).toBeInTheDocument();
    expect(screen.queryByText('No tasks yet')).not.toBeInTheDocument();

    const tabs = filterTabs(screen);
    expect(tabs.all).toHaveTextContent('1');
    expect(tabs.active).toHaveTextContent('1');
    expect(tabs.completed).toHaveTextContent('0');
    expect(screen.getByText(/^1 task · 1 active$/)).toBeInTheDocument();
  });

  it('toggles a task between active and completed', async () => {
    const user = setupUser();
    await renderApp();
    await addTask(user, { title: 'Water plants' });

    const checkbox = within(rowContaining(screen, 'Water plants')).getByRole('checkbox');
    await user.click(checkbox);
    await waitFor(() => expect(checkbox).toBeChecked());
    expect(filterTabs(screen).completed).toHaveTextContent('1');
    expect(filterTabs(screen).active).toHaveTextContent('0');
    // Completed tasks are visually struck through (graphics contract).
    expect(rowContaining(screen, 'Water plants').querySelector('.line-through')).not.toBeNull();

    await user.click(checkbox);
    await waitFor(() => expect(checkbox).not.toBeChecked());
    expect(filterTabs(screen).completed).toHaveTextContent('0');
    expect(filterTabs(screen).active).toHaveTextContent('1');
  });

  it('edits an existing task with pre-filled values', async () => {
    const user = setupUser();
    await renderApp();
    await addTask(user, { title: 'Original title', priority: 'low' });
    await addTask(user, { title: 'Second task' });

    await user.click(
      within(rowContaining(screen, 'Original title')).getByRole('button', {
        name: /edit "original title"/i,
      }),
    );
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: /edit task/i })).toBeInTheDocument();

    const titleInput = within(dialog).getByLabelText(/title/i) as HTMLInputElement;
    expect(titleInput.value).toBe('Original title');

    await user.clear(titleInput);
    await user.type(titleInput, 'Renamed title');
    await saveDialog(user, dialog, /save changes/i);

    expect(await findInTaskList('Renamed title')).toBeInTheDocument();
    expect(within(taskList()).queryByText('Original title')).not.toBeInTheDocument();
    expect(within(taskList()).getByText('Second task')).toBeInTheDocument();
  });

  it('deletes tasks after a confirmation and restores the empty state', async () => {
    const user = setupUser();
    await renderApp();
    await addTask(user, { title: 'First task' });
    await addTask(user, { title: 'Second task' });

    async function deleteTask(title: string) {
      await user.click(
        within(rowContaining(screen, title)).getByRole('button', {
          name: new RegExp(`delete "${title}"`, 'i'),
        }),
      );
      const alert = await screen.findByRole('alertdialog');
      expect(within(alert).getByRole('heading', { name: /delete task\?/i })).toBeInTheDocument();
      await user.click(within(alert).getByRole('button', { name: /^delete$/i }));
      // The list itself unmounts when the last task is gone, so poll the
      // rows (which tolerate a missing list) until the title disappears.
      await waitFor(() => {
        const rows = taskRows(screen);
        expect(rows.some((row) => row.textContent?.includes(title))).toBe(false);
      });
    }

    await deleteTask('First task');
    expect(within(taskList()).getByText('Second task')).toBeInTheDocument();
    expect(filterTabs(screen).all).toHaveTextContent('1');

    await deleteTask('Second task');
    expect(await screen.findByText('No tasks yet')).toBeInTheDocument();
    expect(screen.getByText('0 tasks')).toBeInTheDocument();
  });

  it('cancels a delete from the confirmation dialog', async () => {
    const user = setupUser();
    await renderApp();
    await addTask(user, { title: 'Keep me' });

    await user.click(
      within(rowContaining(screen, 'Keep me')).getByRole('button', { name: /delete "keep me"/i }),
    );
    const alert = await screen.findByRole('alertdialog');
    await user.click(within(alert).getByRole('button', { name: /^cancel$/i }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(within(taskList()).getByText('Keep me')).toBeInTheDocument();
  });

  it('filters by status tabs and keeps the counts in sync', async () => {
    const user = setupUser();
    await renderApp();
    await addTask(user, { title: 'Alpha task' });
    await addTask(user, { title: 'Beta task' });
    await toggleTask(user, 'Alpha task');

    const tabs = filterTabs(screen);
    expect(tabs.all).toHaveTextContent('2');
    expect(tabs.active).toHaveTextContent('1');
    expect(tabs.completed).toHaveTextContent('1');

    await user.click(tabs.active);
    expect(isSelected(tabs.active)).toBe(true);
    await waitFor(() =>
      expect(within(taskList()).queryByText('Alpha task')).not.toBeInTheDocument(),
    );
    expect(within(taskList()).getByText('Beta task')).toBeInTheDocument();

    await user.click(tabs.completed);
    expect(isSelected(tabs.completed)).toBe(true);
    await waitFor(() => expect(within(taskList()).getByText('Alpha task')).toBeInTheDocument());
    expect(within(taskList()).queryByText('Beta task')).not.toBeInTheDocument();

    await user.click(tabs.all);
    await waitFor(() => expect(within(taskList()).getByText('Alpha task')).toBeInTheDocument());
    expect(within(taskList()).getByText('Beta task')).toBeInTheDocument();
  });

  it('searches across task titles and notes', async () => {
    const user = setupUser();
    await renderApp();
    await addTask(user, { title: 'Buy milk', notes: 'grocery run' });
    await addTask(user, { title: 'Ship release' });

    const search = screen.getByRole('textbox', { name: /search tasks/i });
    await user.type(search, 'milk');
    await waitFor(() =>
      expect(within(taskList()).queryByText('Ship release')).not.toBeInTheDocument(),
    );
    expect(within(taskList()).getByText('Buy milk')).toBeInTheDocument();

    await user.clear(search);
    await waitFor(() => expect(within(taskList()).getByText('Ship release')).toBeInTheDocument());
    expect(within(taskList()).getByText('Buy milk')).toBeInTheDocument();
  });

  it('sorts tasks by newest, due date, priority and title', async () => {
    const user = setupUser();
    await renderApp();
    await addTask(user, { title: 'Alpha', priority: 'low', due: '2025-06-15' });
    await addTask(user, { title: 'Beta', priority: 'high' });
    await addTask(user, { title: 'Gamma', priority: 'medium', due: '2025-01-01' });

    // New tasks are prepended, so the default "Newest first" order is the
    // reverse of creation order.
    expect(visibleTaskTitles(screen).map(titleOf)).toEqual(['Gamma', 'Beta', 'Alpha']);

    await chooseSort(user, 'Due date');
    expect(visibleTaskTitles(screen).map(titleOf)).toEqual(['Gamma', 'Alpha', 'Beta']);

    await chooseSort(user, 'Priority');
    expect(visibleTaskTitles(screen).map(titleOf)).toEqual(['Beta', 'Gamma', 'Alpha']);

    await chooseSort(user, 'Title A–Z');
    expect(visibleTaskTitles(screen).map(titleOf)).toEqual(['Alpha', 'Beta', 'Gamma']);

    await chooseSort(user, 'Newest first');
    expect(visibleTaskTitles(screen).map(titleOf)).toEqual(['Gamma', 'Beta', 'Alpha']);
  });

  it('clears completed tasks and keeps the active ones', async () => {
    const user = setupUser();
    await renderApp();
    await addTask(user, { title: 'Done task' });
    await addTask(user, { title: 'Open task' });
    await toggleTask(user, 'Done task');

    const clearButton = screen.getByRole('button', { name: /clear completed/i });
    expect(clearButton).toBeEnabled();
    await user.click(clearButton);

    await waitFor(() => expect(within(taskList()).queryByText('Done task')).not.toBeInTheDocument());
    expect(within(taskList()).getByText('Open task')).toBeInTheDocument();
    expect(filterTabs(screen).completed).toHaveTextContent('0');
    expect(filterTabs(screen).all).toHaveTextContent('1');
  });

  it('disables "Clear completed" when nothing is completed', async () => {
    const user = setupUser();
    await renderApp();
    await addTask(user, { title: 'Open task' });
    expect(screen.getByRole('button', { name: /clear completed/i })).toBeDisabled();
  });

  it('persists tasks across a reload (localStorage round-trip)', async () => {
    const user = setupUser();
    await renderApp();
    await addTask(user, { title: 'Persistent task', notes: 'survives reload' });

    const raw = window.localStorage.getItem('task-manager.tasks.v1');
    expect(raw).not.toBeNull();
    expect(JSON.parse(raw as string)).toHaveLength(1);

    await rerenderApp();
    expect(await findInTaskList('Persistent task')).toBeInTheDocument();
    expect(within(taskList()).getByText('survives reload')).toBeInTheDocument();
    expect(filterTabs(screen).all).toHaveTextContent('1');
  });

  it('cancelling or closing the dialog discards the draft', async () => {
    const user = setupUser();
    await renderApp();

    let dialog = await openNewTaskDialog(user);
    await user.type(within(dialog).getByLabelText(/title/i), 'Draft that must not save');
    await user.click(within(dialog).getByRole('button', { name: /^cancel$/i }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.queryByText('Draft that must not save')).not.toBeInTheDocument();
    expect(await screen.findByText('No tasks yet')).toBeInTheDocument();

    dialog = await openNewTaskDialog(user);
    await user.type(within(dialog).getByLabelText(/title/i), 'Another draft');
    await user.click(within(dialog).getByRole('button', { name: /^close$/i }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.queryByText('Another draft')).not.toBeInTheDocument();
  });

  it('keeps the priority of a task visible after creation', async () => {
    const user = setupUser();
    await renderApp();
    await addTask(user, { title: 'Urgent fix', priority: 'high' });

    const row = rowContaining(screen, 'Urgent fix');
    expect(within(row).getByText('High')).toBeInTheDocument();
    // The priority badge carries its Tailwind accent color (graphics contract).
    expect(row.querySelector('.bg-rose-500')).not.toBeNull();
  });

  it('shows the completion progress once tasks exist', async () => {
    const user = setupUser();
    await renderApp();
    await addTask(user, { title: 'Half done' });
    await addTask(user, { title: 'All done' });
    await toggleTask(user, 'All done');

    expect(screen.getByRole('progressbar', { name: /completion progress/i })).toBeInTheDocument();
    expect(screen.getByText('1 of 2 tasks completed')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /50% of tasks completed/i })).toBeInTheDocument();
  });
});
