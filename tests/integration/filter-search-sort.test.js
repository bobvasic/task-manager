/**
 * Integration tests: filtering by status, searching, and sorting.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  activeFilter,
  addTask,
  itemByTitle,
  openApp,
  requireApp,
  selectFilter,
  setSearch,
  setSort,
  tabCount,
  toggleItem,
  visibleTitles,
} from '../helpers/dom.js';

async function setup(t, options = {}) {
  const ctx = await openApp(options);
  if (!requireApp(t, ctx)) return null;
  return ctx;
}

/** Seed three tasks: two active, one completed. */
function seedMixed(doc) {
  addTask(doc, { title: 'Active alpha', notes: 'shopping list' });
  addTask(doc, { title: 'Active beta' });
  addTask(doc, { title: 'Completed gamma' });
  toggleItem(itemByTitle(doc, 'Completed gamma'));
}

test('filter tabs update aria-selected and the active class', async (t) => {
  const ctx = await setup(t);
  if (!ctx) return;
  const { document: doc } = ctx;

  assert.equal(activeFilter(doc), 'all');
  const tabs = () => [...doc.querySelectorAll('.tab[role="tab"]')];

  selectFilter(doc, 'completed');
  assert.equal(activeFilter(doc), 'completed');
  assert.equal(tabs().filter((tab) => tab.getAttribute('aria-selected') === 'true').length, 1);
  assert.equal(tabs().find((tab) => tab.classList.contains('is-active')).getAttribute('data-filter'), 'completed');

  selectFilter(doc, 'all');
  assert.equal(activeFilter(doc), 'all');
});

test('active filter shows only active tasks', async (t) => {
  const ctx = await setup(t);
  if (!ctx) return;
  const { document: doc } = ctx;

  seedMixed(doc);
  selectFilter(doc, 'active');
  // Default sort is newest-first, so the most recently added comes first.
  assert.deepEqual(visibleTitles(doc), ['Active beta', 'Active alpha']);
});

test('completed filter shows only completed tasks', async (t) => {
  const ctx = await setup(t);
  if (!ctx) return;
  const { document: doc } = ctx;

  seedMixed(doc);
  selectFilter(doc, 'completed');
  assert.deepEqual(visibleTitles(doc), ['Completed gamma']);
});

test('all filter shows every task regardless of state', async (t) => {
  const ctx = await setup(t);
  if (!ctx) return;
  const { document: doc } = ctx;

  seedMixed(doc);
  selectFilter(doc, 'active');
  selectFilter(doc, 'all');
  assert.deepEqual(visibleTitles(doc), ['Completed gamma', 'Active beta', 'Active alpha']);
});

test('search matches titles case-insensitively', async (t) => {
  const ctx = await setup(t);
  if (!ctx) return;
  const { document: doc } = ctx;

  addTask(doc, { title: 'Buy milk' });
  addTask(doc, { title: 'Pay bills' });

  setSearch(doc, 'MILK');
  assert.deepEqual(visibleTitles(doc), ['Buy milk']);

  setSearch(doc, 'bills');
  assert.deepEqual(visibleTitles(doc), ['Pay bills']);
});

test('search also matches notes', async (t) => {
  const ctx = await setup(t);
  if (!ctx) return;
  const { document: doc } = ctx;

  addTask(doc, { title: 'Errand', notes: 'collect package from post office' });
  addTask(doc, { title: 'Other', notes: 'unrelated' });

  setSearch(doc, 'package');
  assert.deepEqual(visibleTitles(doc), ['Errand']);
});

test('clearing the search restores the full visible list', async (t) => {
  const ctx = await setup(t);
  if (!ctx) return;
  const { document: doc } = ctx;

  addTask(doc, { title: 'Alpha' });
  addTask(doc, { title: 'Beta' });
  setSearch(doc, 'Alpha');
  assert.deepEqual(visibleTitles(doc), ['Alpha']);
  setSearch(doc, '');
  assert.deepEqual(visibleTitles(doc), ['Beta', 'Alpha']);
});

test('search respects the current status filter', async (t) => {
  const ctx = await setup(t);
  if (!ctx) return;
  const { document: doc } = ctx;

  seedMixed(doc);
  selectFilter(doc, 'active');
  setSearch(doc, 'gamma'); // only the completed task matches
  assert.deepEqual(visibleTitles(doc), []);
  setSearch(doc, 'alpha');
  assert.deepEqual(visibleTitles(doc), ['Active alpha']);
});

test('sort by due date (due-asc) orders tasks by their due date', async (t) => {
  const ctx = await setup(t, { clockStart: Date.UTC(2026, 0, 1) });
  if (!ctx) return;
  const { document: doc } = ctx;

  addTask(doc, { title: 'Late', due: '2026-12-25' });
  addTask(doc, { title: 'Soon', due: '2026-03-02' });
  addTask(doc, { title: 'Middle', due: '2026-07-04' });

  setSort(doc, 'due-asc');
  assert.deepEqual(visibleTitles(doc), ['Soon', 'Middle', 'Late']);
});

test('sort by due date (due-asc) puts tasks without a due date last', async (t) => {
  const ctx = await setup(t, { clockStart: Date.UTC(2026, 0, 1) });
  if (!ctx) return;
  const { document: doc } = ctx;

  addTask(doc, { title: 'No date' });
  addTask(doc, { title: 'Dated', due: '2026-03-02' });

  setSort(doc, 'due-asc');
  assert.deepEqual(visibleTitles(doc), ['Dated', 'No date']);
});

test('sort by priority (priority-desc) orders high > medium > low', async (t) => {
  const ctx = await setup(t, { clockStart: Date.UTC(2026, 0, 1) });
  if (!ctx) return;
  const { document: doc } = ctx;

  addTask(doc, { title: 'Low one', priority: 'low' });
  addTask(doc, { title: 'High one', priority: 'high' });
  addTask(doc, { title: 'Medium one', priority: 'medium' });

  setSort(doc, 'priority-desc');
  assert.deepEqual(visibleTitles(doc), ['High one', 'Medium one', 'Low one']);
});

test('sort by title (alpha-asc) orders titles case-insensitively', async (t) => {
  const ctx = await setup(t, { clockStart: Date.UTC(2026, 0, 1) });
  if (!ctx) return;
  const { document: doc } = ctx;

  addTask(doc, { title: 'zebra' });
  addTask(doc, { title: 'Apple' });
  addTask(doc, { title: 'mango' });

  setSort(doc, 'alpha-asc');
  assert.deepEqual(visibleTitles(doc), ['Apple', 'mango', 'zebra']);
});

test('sorting back to created-desc restores newest-first order', async (t) => {
  const ctx = await setup(t, { clockStart: Date.UTC(2026, 0, 1) });
  if (!ctx) return;
  const { document: doc } = ctx;

  addTask(doc, { title: 'First', priority: 'high' });
  addTask(doc, { title: 'Second', priority: 'low' });
  setSort(doc, 'priority-desc');
  assert.deepEqual(visibleTitles(doc), ['First', 'Second']);
  setSort(doc, 'created-desc');
  assert.deepEqual(visibleTitles(doc), ['Second', 'First']);
});

test('tab counts stay correct while filtered', async (t) => {
  const ctx = await setup(t);
  if (!ctx) return;
  const { document: doc } = ctx;

  seedMixed(doc);
  selectFilter(doc, 'active');
  assert.equal(tabCount(doc, 'all'), '3');
  assert.equal(tabCount(doc, 'active'), '2');
  assert.equal(tabCount(doc, 'completed'), '1');
});
