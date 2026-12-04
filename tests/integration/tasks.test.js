/**
 * Integration tests: task lifecycle — rendering, toggling, deleting,
 * clearing completed, empty state, tab counts and the footer summary.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  SEL,
  addTask,
  deleteItem,
  emptyTitle,
  emptyVisible,
  getVisibleItems,
  isCompleted,
  itemByTitle,
  itemCreated,
  itemTitle,
  openApp,
  requireApp,
  summaryText,
  tabCount,
  toggleItem,
  visibleTitles,
} from '../helpers/dom.js';

async function setup(t, options = {}) {
  const ctx = await openApp(options);
  if (!requireApp(t, ctx)) return null;
  return ctx;
}

test('first load shows the empty state, zero counts and a populated date subtitle', async (t) => {
  const ctx = await setup(t);
  if (!ctx) return;
  const { document: doc } = ctx;

  assert.equal(getVisibleItems(doc).length, 0);
  assert.ok(emptyVisible(doc), 'empty state must be visible with no tasks');
  assert.equal(emptyTitle(doc), 'No tasks yet');
  assert.equal(tabCount(doc, 'all'), '0');
  assert.equal(tabCount(doc, 'active'), '0');
  assert.equal(tabCount(doc, 'completed'), '0');
  assert.equal(summaryText(doc), '0 tasks');

  const subtitle = doc.querySelector(SEL.subtitle).textContent.trim();
  assert.ok(subtitle.length > 0, 'date subtitle must be populated');
  assert.match(subtitle, /\d/, 'date subtitle must include a date');
});

test('adding a task hides the empty state and renders the item', async (t) => {
  const ctx = await setup(t);
  if (!ctx) return;
  const { document: doc } = ctx;

  assert.ok(emptyVisible(doc));
  addTask(doc, { title: 'First task' });
  assert.ok(!emptyVisible(doc), 'empty state must hide once a task exists');
  assert.deepEqual(visibleTitles(doc), ['First task']);
  assert.match(itemCreated(itemByTitle(doc, 'First task')), /\S/, 'created timestamp must be rendered');
});

test('footer summary tracks the task count with correct pluralization', async (t) => {
  const ctx = await setup(t);
  if (!ctx) return;
  const { document: doc } = ctx;

  addTask(doc, { title: 'One' });
  assert.equal(summaryText(doc), '1 task');
  addTask(doc, { title: 'Two' });
  assert.equal(summaryText(doc), '2 tasks');
});

test('tab counts track all/active/completed totals', async (t) => {
  const ctx = await setup(t);
  if (!ctx) return;
  const { document: doc } = ctx;

  addTask(doc, { title: 'A' });
  addTask(doc, { title: 'B' });
  addTask(doc, { title: 'C' });
  assert.equal(tabCount(doc, 'all'), '3');
  assert.equal(tabCount(doc, 'active'), '3');
  assert.equal(tabCount(doc, 'completed'), '0');

  toggleItem(itemByTitle(doc, 'B'));
  assert.equal(tabCount(doc, 'all'), '3');
  assert.equal(tabCount(doc, 'active'), '2');
  assert.equal(tabCount(doc, 'completed'), '1');
});

test('toggling a task marks it complete and untoggling restores it', async (t) => {
  const ctx = await setup(t);
  if (!ctx) return;
  const { document: doc } = ctx;

  addTask(doc, { title: 'Toggle me' });
  const item = itemByTitle(doc, 'Toggle me');
  assert.equal(isCompleted(item), false);

  toggleItem(item);
  assert.equal(isCompleted(itemByTitle(doc, 'Toggle me')), true);

  toggleItem(itemByTitle(doc, 'Toggle me'));
  assert.equal(isCompleted(itemByTitle(doc, 'Toggle me')), false);
});

test('deleting a task removes it and updates counts and summary', async (t) => {
  const ctx = await setup(t);
  if (!ctx) return;
  const { document: doc } = ctx;

  addTask(doc, { title: 'Keep' });
  addTask(doc, { title: 'Remove' });
  deleteItem(itemByTitle(doc, 'Remove'));

  assert.deepEqual(visibleTitles(doc), ['Keep']);
  assert.equal(tabCount(doc, 'all'), '1');
  assert.equal(summaryText(doc), '1 task');
});

test('deleting the last task brings the empty state back', async (t) => {
  const ctx = await setup(t);
  if (!ctx) return;
  const { document: doc } = ctx;

  addTask(doc, { title: 'Sole task' });
  deleteItem(itemByTitle(doc, 'Sole task'));
  assert.equal(getVisibleItems(doc).length, 0);
  assert.ok(emptyVisible(doc), 'empty state must return after the last task is deleted');
});

test('clear completed removes only completed tasks', async (t) => {
  const ctx = await setup(t);
  if (!ctx) return;
  const { document: doc } = ctx;

  addTask(doc, { title: 'Active one' });
  addTask(doc, { title: 'Done one' });
  addTask(doc, { title: 'Done two' });
  toggleItem(itemByTitle(doc, 'Done one'));
  toggleItem(itemByTitle(doc, 'Done two'));

  doc.querySelector(SEL.clearCompleted).click();

  assert.deepEqual(visibleTitles(doc), ['Active one']);
  assert.equal(tabCount(doc, 'all'), '1');
  assert.equal(tabCount(doc, 'active'), '1');
  assert.equal(tabCount(doc, 'completed'), '0');
  assert.equal(summaryText(doc), '1 task');
});

test('clear completed with nothing completed is a safe no-op', async (t) => {
  const ctx = await setup(t);
  if (!ctx) return;
  const { document: doc } = ctx;

  addTask(doc, { title: 'Still here' });
  doc.querySelector(SEL.clearCompleted).click();
  assert.deepEqual(visibleTitles(doc), ['Still here']);
});

test('new tasks render newest-first by default (created-desc)', async (t) => {
  const ctx = await setup(t, { clockStart: Date.UTC(2026, 0, 1) });
  if (!ctx) return;
  const { document: doc } = ctx;

  addTask(doc, { title: 'Oldest' });
  addTask(doc, { title: 'Middle' });
  addTask(doc, { title: 'Newest' });

  assert.deepEqual(visibleTitles(doc), ['Newest', 'Middle', 'Oldest']);
});
