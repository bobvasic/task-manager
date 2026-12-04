/**
 * Integration tests: the task dialog — open/close, validation, add, edit.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  SEL,
  addTask,
  cancelDialog,
  closeDialog,
  getVisibleItems,
  isDialogOpen,
  itemByTitle,
  itemDue,
  itemNotes,
  itemPriority,
  itemTitle,
  openApp,
  openDialog,
  requireApp,
  setDue,
  setNotes,
  setPriority,
  setTitle,
  submitDialog,
  visibleTitles,
} from '../helpers/dom.js';

async function setup(t) {
  const ctx = await openApp();
  if (!requireApp(t, ctx)) return null;
  return ctx;
}

test('New task button opens the dialog in create mode', async (t) => {
  const ctx = await setup(t);
  if (!ctx) return;
  const { document: doc } = ctx;

  assert.ok(!isDialogOpen(doc));
  openDialog(doc);
  assert.ok(isDialogOpen(doc));
  assert.equal(doc.querySelector(SEL.dialogTitle).textContent.trim(), 'New task');
  assert.match(doc.querySelector(SEL.saveBtn).textContent, /Add task/);
});

test('close (✕) button closes the dialog without adding a task', async (t) => {
  const ctx = await setup(t);
  if (!ctx) return;
  const { document: doc } = ctx;

  openDialog(doc);
  setTitle(doc, 'Should not persist');
  closeDialog(doc);
  assert.ok(!isDialogOpen(doc));
  assert.equal(getVisibleItems(doc).length, 0);
});

test('cancel button closes the dialog without adding a task', async (t) => {
  const ctx = await setup(t);
  if (!ctx) return;
  const { document: doc } = ctx;

  openDialog(doc);
  setTitle(doc, 'Should not persist');
  setNotes(doc, 'Discarded notes');
  cancelDialog(doc);
  assert.ok(!isDialogOpen(doc));
  assert.equal(getVisibleItems(doc).length, 0);
});

test('submitting an empty title shows the validation error and keeps the dialog open', async (t) => {
  const ctx = await setup(t);
  if (!ctx) return;
  const { document: doc } = ctx;

  openDialog(doc);
  submitDialog(doc);
  assert.ok(isDialogOpen(doc), 'dialog must stay open on invalid input');
  assert.ok(!doc.querySelector(SEL.titleError).hasAttribute('hidden'), 'error message must be shown');
  assert.equal(getVisibleItems(doc).length, 0, 'no task may be added');
});

test('whitespace-only title is rejected like an empty one', async (t) => {
  const ctx = await setup(t);
  if (!ctx) return;
  const { document: doc } = ctx;

  openDialog(doc);
  setTitle(doc, '   ');
  submitDialog(doc);
  assert.ok(isDialogOpen(doc));
  assert.ok(!doc.querySelector(SEL.titleError).hasAttribute('hidden'));
  assert.equal(getVisibleItems(doc).length, 0);
});

test('adding a valid task closes the dialog and resets the form', async (t) => {
  const ctx = await setup(t);
  if (!ctx) return;
  const { document: doc } = ctx;

  openDialog(doc);
  setTitle(doc, 'Walk the dog');
  submitDialog(doc);

  assert.ok(!isDialogOpen(doc), 'dialog must close after a successful add');
  assert.equal(visibleTitles(doc).length, 1);
  assert.equal(itemTitle(getVisibleItems(doc)[0]), 'Walk the dog');

  // The form must be reset for the next task.
  openDialog(doc);
  assert.equal(doc.querySelector(SEL.title).value, '');
  assert.equal(doc.querySelector(SEL.notes).value, '');
  assert.equal(doc.querySelector(SEL.due).value, '');
  assert.equal(doc.querySelector('input[name="priority"][value="medium"]').checked, true);
});

test('title is trimmed of surrounding whitespace on save', async (t) => {
  const ctx = await setup(t);
  if (!ctx) return;
  const { document: doc } = ctx;

  addTask(doc, { title: '   Buy milk   ' });
  assert.deepEqual(visibleTitles(doc), ['Buy milk']);
});

test('a task with notes, due date and priority renders all of them', async (t) => {
  const ctx = await setup(t);
  if (!ctx) return;
  const { document: doc } = ctx;

  addTask(doc, {
    title: 'Ship release',
    notes: 'Tag v2.0 and publish.',
    due: '2026-12-20',
    priority: 'high',
  });

  const item = itemByTitle(doc, 'Ship release');
  assert.ok(item, 'task must be rendered');
  assert.equal(itemNotes(item), 'Tag v2.0 and publish.');
  assert.match(itemDue(item), /2026/, 'due date must be displayed in some readable form');
  assert.equal(itemPriority(item), 'high');
});

test('a task added without priority defaults to medium', async (t) => {
  const ctx = await setup(t);
  if (!ctx) return;
  const { document: doc } = ctx;

  addTask(doc, { title: 'Plain task' });
  assert.equal(itemPriority(itemByTitle(doc, 'Plain task')), 'medium');
});

test('edit opens the dialog prefilled and retitled', async (t) => {
  const ctx = await setup(t);
  if (!ctx) return;
  const { document: doc } = ctx;

  addTask(doc, { title: 'Original', notes: 'Keep me', due: '2026-12-20', priority: 'high' });
  const item = itemByTitle(doc, 'Original');
  item.querySelector('.task-item__edit').click();

  assert.ok(isDialogOpen(doc));
  assert.equal(doc.querySelector(SEL.dialogTitle).textContent.trim(), 'Edit task');
  assert.match(doc.querySelector(SEL.saveBtn).textContent, /Save/);
  assert.equal(doc.querySelector(SEL.title).value, 'Original');
  assert.equal(doc.querySelector(SEL.notes).value, 'Keep me');
  assert.equal(doc.querySelector(SEL.due).value, '2026-12-20');
  assert.equal(doc.querySelector('input[name="priority"][value="high"]').checked, true);
});

test('saving an edit updates the task in place without creating a duplicate', async (t) => {
  const ctx = await setup(t);
  if (!ctx) return;
  const { document: doc } = ctx;

  addTask(doc, { title: 'Original', notes: 'Old notes' });
  const item = itemByTitle(doc, 'Original');
  item.querySelector('.task-item__edit').click();
  setTitle(doc, 'Renamed');
  setNotes(doc, 'New notes');
  setPriority(doc, 'low');
  submitDialog(doc);

  assert.ok(!isDialogOpen(doc));
  const items = getVisibleItems(doc);
  assert.equal(items.length, 1, 'editing must not duplicate the task');
  assert.equal(itemTitle(items[0]), 'Renamed');
  assert.equal(itemNotes(items[0]), 'New notes');
  assert.equal(itemPriority(items[0]), 'low');
});

test('cancelling an edit leaves the original task unchanged', async (t) => {
  const ctx = await setup(t);
  if (!ctx) return;
  const { document: doc } = ctx;

  addTask(doc, { title: 'Original' });
  const item = itemByTitle(doc, 'Original');
  item.querySelector('.task-item__edit').click();
  setTitle(doc, 'Should be discarded');
  cancelDialog(doc);

  assert.deepEqual(visibleTitles(doc), ['Original']);
});

test('submitting an edit with an empty title is rejected and keeps the original', async (t) => {
  const ctx = await setup(t);
  if (!ctx) return;
  const { document: doc } = ctx;

  addTask(doc, { title: 'Original' });
  const item = itemByTitle(doc, 'Original');
  item.querySelector('.task-item__edit').click();
  setTitle(doc, '');
  submitDialog(doc);

  assert.ok(isDialogOpen(doc), 'dialog must stay open on invalid edit');
  assert.ok(!doc.querySelector(SEL.titleError).hasAttribute('hidden'));
  // Cancel out, then confirm nothing changed.
  cancelDialog(doc);
  assert.deepEqual(visibleTitles(doc), ['Original']);
});

test('editing the due date to empty clears it on the rendered item', async (t) => {
  const ctx = await setup(t);
  if (!ctx) return;
  const { document: doc } = ctx;

  addTask(doc, { title: 'Dated', due: '2026-12-20' });
  const item = itemByTitle(doc, 'Dated');
  item.querySelector('.task-item__edit').click();
  setDue(doc, '');
  submitDialog(doc);

  const updated = itemByTitle(doc, 'Dated');
  assert.equal(itemDue(updated), '', 'due date must be cleared after the edit');
});
