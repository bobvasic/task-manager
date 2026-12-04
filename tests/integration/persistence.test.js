/**
 * Integration tests: localStorage persistence and reload behavior.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  SEL,
  addTask,
  deleteItem,
  getVisibleItems,
  isCompleted,
  itemByTitle,
  itemNotes,
  itemPriority,
  itemTitle,
  openApp,
  reloadApp,
  requireApp,
  setPriority,
  setTitle,
  storageContainsText,
  submitDialog,
  tabCount,
  toggleItem,
  visibleTitles,
} from '../helpers/dom.js';

async function setup(t, options = {}) {
  const ctx = await openApp(options);
  if (!requireApp(t, ctx)) return null;
  return ctx;
}

test('tasks survive a full page reload', async (t) => {
  const ctx = await setup(t, { clockStart: Date.UTC(2026, 0, 1) });
  if (!ctx) return;
  const { document: doc } = ctx;

  addTask(doc, { title: 'Survivor one' });
  addTask(doc, { title: 'Survivor two', notes: 'with notes' });

  const reloaded = await reloadApp(ctx);
  assert.deepEqual(visibleTitles(reloaded.document), ['Survivor two', 'Survivor one']);
  assert.equal(itemNotes(itemByTitle(reloaded.document, 'Survivor two')), 'with notes');
});

test('completed state survives a reload', async (t) => {
  const ctx = await setup(t);
  if (!ctx) return;
  const { document: doc } = ctx;

  addTask(doc, { title: 'Done' });
  addTask(doc, { title: 'Pending' });
  toggleItem(itemByTitle(doc, 'Done'));

  const reloaded = await reloadApp(ctx);
  assert.equal(isCompleted(itemByTitle(reloaded.document, 'Done')), true);
  assert.equal(isCompleted(itemByTitle(reloaded.document, 'Pending')), false);
  assert.equal(tabCount(reloaded.document, 'active'), '1');
  assert.equal(tabCount(reloaded.document, 'completed'), '1');
});

test('edits survive a reload', async (t) => {
  const ctx = await setup(t);
  if (!ctx) return;
  const { document: doc } = ctx;

  addTask(doc, { title: 'Original', notes: 'Old notes', priority: 'low' });
  const item = itemByTitle(doc, 'Original');
  item.querySelector('.task-item__edit').click();
  setTitle(doc, 'Renamed');
  setPriority(doc, 'high');
  submitDialog(doc);

  const reloaded = await reloadApp(ctx);
  assert.deepEqual(visibleTitles(reloaded.document), ['Renamed']);
  assert.equal(itemNotes(itemByTitle(reloaded.document, 'Renamed')), 'Old notes');
  assert.equal(itemPriority(itemByTitle(reloaded.document, 'Renamed')), 'high');
});

test('deletions survive a reload', async (t) => {
  const ctx = await setup(t);
  if (!ctx) return;
  const { document: doc } = ctx;

  addTask(doc, { title: 'Stays' });
  addTask(doc, { title: 'Goes away' });
  deleteItem(itemByTitle(doc, 'Goes away'));

  const reloaded = await reloadApp(ctx);
  assert.deepEqual(visibleTitles(reloaded.document), ['Stays']);
});

test('cleared completed tasks stay cleared after a reload', async (t) => {
  const ctx = await setup(t);
  if (!ctx) return;
  const { document: doc } = ctx;

  addTask(doc, { title: 'Active' });
  addTask(doc, { title: 'Finished' });
  toggleItem(itemByTitle(doc, 'Finished'));
  doc.querySelector(SEL.clearCompleted).click();

  const reloaded = await reloadApp(ctx);
  assert.deepEqual(visibleTitles(reloaded.document), ['Active']);
  assert.equal(tabCount(reloaded.document, 'completed'), '0');
});

test('task data is actually written to localStorage', async (t) => {
  const ctx = await setup(t);
  if (!ctx) return;
  const { document: doc, window } = ctx;

  addTask(doc, { title: 'Persist me please' });
  assert.ok(
    storageContainsText(window, 'Persist me please'),
    'the task title must appear somewhere in localStorage after adding',
  );
});

test('the app stays usable after a reload (new tasks can be added)', async (t) => {
  const ctx = await setup(t);
  if (!ctx) return;
  const { document: doc } = ctx;

  addTask(doc, { title: 'Before reload' });
  const reloaded = await reloadApp(ctx);
  addTask(reloaded.document, { title: 'After reload' });

  assert.equal(getVisibleItems(reloaded.document).length, 2);
  assert.ok(itemByTitle(reloaded.document, 'After reload'));
});
