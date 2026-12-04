/**
 * Unit tests: the static HTML contract.
 *
 * These run against index.html only (no app.js required), pinning down the
 * ids, attributes and accessibility wiring the app's UI behavior depends on.
 * If the frontend renames or removes any of these, this suite fails fast.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

import { INDEX_HTML } from '../helpers/dom.js';

const html = readFileSync(INDEX_HTML, 'utf8');
const document = new JSDOM(html).window.document;

/** Every element the UI tests interact with must exist exactly once. */
const REQUIRED_IDS = [
  'date-subtitle',
  'add-task-btn',
  'count-all',
  'count-active',
  'count-completed',
  'search-input',
  'sort-select',
  'clear-completed-btn',
  'task-list',
  'empty-state',
  'empty-state-title',
  'empty-state-text',
  'footer-summary',
  'task-dialog',
  'task-form',
  'dialog-title',
  'dialog-close-btn',
  'task-title',
  'task-title-error',
  'task-notes',
  'task-due',
  'dialog-cancel-btn',
  'dialog-save-btn',
  'task-item-template',
];

test('document metadata and structure', () => {
  assert.equal(document.title, 'Task Manager');
  assert.equal(document.documentElement.lang, 'en');
  assert.equal(document.querySelectorAll('h1').length, 1);
  assert.equal(document.querySelector('h1').textContent.trim(), 'Tasks');
  const dialog = document.getElementById('task-dialog');
  assert.ok(dialog, 'task dialog must exist');
  assert.equal(dialog.getAttribute('aria-labelledby'), 'dialog-title');
});

test('every id referenced by the UI contract exists exactly once', () => {
  for (const id of REQUIRED_IDS) {
    const matches = document.querySelectorAll(`#${id}`);
    assert.equal(matches.length, 1, `#${id} must exist exactly once (found ${matches.length})`);
  }
});

test('"New task" button is a dialog trigger with the right type', () => {
  const btn = document.getElementById('add-task-btn');
  assert.equal(btn.type, 'button');
  assert.equal(btn.getAttribute('aria-haspopup'), 'dialog');
});

test('filter tabs expose data-filter attributes and start on "all"', () => {
  const tabs = [...document.querySelectorAll('.tab[role="tab"]')];
  const filters = tabs.map((t) => t.getAttribute('data-filter'));
  assert.deepEqual(filters, ['all', 'active', 'completed']);
  const selected = tabs.filter((t) => t.getAttribute('aria-selected') === 'true');
  assert.equal(selected.length, 1, 'exactly one tab starts selected');
  assert.equal(selected[0].getAttribute('data-filter'), 'all');
  for (const filter of filters) {
    assert.ok(document.getElementById(`count-${filter}`), `tab count element #count-${filter} must exist`);
  }
});

test('sort select offers the four documented sort orders', () => {
  const options = [...document.getElementById('sort-select').options].map((o) => o.value);
  assert.deepEqual(options, ['created-desc', 'due-asc', 'priority-desc', 'alpha-asc']);
  assert.equal(document.getElementById('sort-select').value, 'created-desc', 'default sort is newest first');
});

test('search input is accessible', () => {
  const input = document.getElementById('search-input');
  assert.equal(input.type, 'search');
  assert.equal(input.getAttribute('aria-label'), 'Search tasks');
});

test('task form uses dialog method with novalidate (custom validation)', () => {
  const form = document.getElementById('task-form');
  assert.equal(form.getAttribute('method'), 'dialog');
  assert.ok(form.hasAttribute('novalidate'));
  const save = document.getElementById('dialog-save-btn');
  assert.equal(save.type, 'submit');
});

test('title field enforces required and maxlength', () => {
  const title = document.getElementById('task-title');
  assert.ok(title.hasAttribute('required'));
  assert.equal(title.getAttribute('maxlength'), '200');
  assert.equal(document.getElementById('task-notes').getAttribute('maxlength'), '2000');
  const error = document.getElementById('task-title-error');
  assert.ok(error.hasAttribute('hidden'), 'title error starts hidden');
});

test('priority picker offers low/medium/high with medium default', () => {
  const radios = [...document.querySelectorAll('input[name="priority"]')];
  assert.deepEqual(radios.map((r) => r.value), ['low', 'medium', 'high']);
  const checked = radios.filter((r) => r.checked);
  assert.equal(checked.length, 1);
  assert.equal(checked[0].value, 'medium');
});

test('dialog starts closed and buttons have explicit types', () => {
  assert.ok(!document.getElementById('task-dialog').hasAttribute('open'), 'dialog starts closed');
  for (const [id, type] of [['dialog-close-btn', 'button'], ['dialog-cancel-btn', 'button'], ['dialog-save-btn', 'submit']]) {
    assert.equal(document.getElementById(id).type, type, `#${id} must be type=${type}`);
  }
});

test('empty state starts hidden with expected copy', () => {
  const empty = document.getElementById('empty-state');
  assert.ok(empty.hasAttribute('hidden'), 'empty state starts hidden');
  assert.equal(document.getElementById('empty-state-title').textContent.trim(), 'No tasks yet');
});

test('footer summary starts at zero tasks', () => {
  assert.equal(document.getElementById('footer-summary').textContent.trim(), '0 tasks');
});

test('task item template exposes the fields and actions the UI depends on', () => {
  const template = document.getElementById('task-item-template');
  const item = template.content.querySelector('.task-item');
  assert.ok(item, 'template must contain one .task-item');
  assert.equal(template.content.querySelectorAll('.task-item').length, 1);
  for (const sel of ['.task-item__toggle', '.task-item__title', '.task-item__notes', '.task-item__due', '.task-item__created', '.priority-dot']) {
    assert.ok(item.querySelector(sel), `template must contain ${sel}`);
  }
  const toggle = item.querySelector('.task-item__toggle');
  assert.equal(toggle.type, 'checkbox');
  const edit = item.querySelector('.task-item__edit');
  const del = item.querySelector('.task-item__delete');
  assert.equal(edit.getAttribute('aria-label'), 'Edit task');
  assert.equal(del.getAttribute('aria-label'), 'Delete task');
  assert.equal(edit.type, 'button');
  assert.equal(del.type, 'button');
});

test('priority picker modifier classes match the ones tasks render with', () => {
  // The contract: a task item's .priority-dot carries priority-dot--{level}.
  for (const level of ['low', 'medium', 'high']) {
    const dot = document.querySelector(`.priority-dot--${level}`);
    assert.ok(dot, `.priority-dot--${level} must exist in the picker`);
  }
});
