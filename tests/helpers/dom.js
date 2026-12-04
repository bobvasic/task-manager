/**
 * jsdom test harness for the task-manager single-page app.
 *
 * The app under test is the plain-script `app.js` referenced by `index.html`.
 * The suite is a black-box, UI-level spec: it never imports app internals and
 * only interacts through the DOM and localStorage, so it works no matter how
 * the frontend structures its code.
 *
 * Conventions the suite relies on (kept intentionally framework-free):
 *  - The app boots as a classic script loaded at the end of <body>.
 *  - Filtered-out task items are either removed from the DOM or marked with
 *    the `hidden` attribute; `#empty-state` visibility uses `hidden` too.
 *  - Task completion is exposed via the `.task-item__toggle` checkbox.
 *  - Priority is rendered as a `priority-dot--{low|medium|high}` class on the
 *    `.priority-dot` element (the same modifiers the picker uses).
 *  - Editing reuses `#task-dialog` with `#dialog-title` = "Edit task" and a
 *    save button labelled "Save".
 *  - Data is persisted to localStorage under any key(s) the app chooses.
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const INDEX_HTML = path.join(ROOT, 'index.html');

/** Path of the app script under test. Override with APP_UNDER_TEST for harness self-checks. */
export function appSourcePath() {
  const override = process.env.APP_UNDER_TEST;
  if (override) return path.resolve(ROOT, override);
  return path.join(ROOT, 'app.js');
}

export function readAppSource() {
  const appPath = appSourcePath();
  if (!existsSync(appPath)) return { appPath, source: null };
  return { appPath, source: readFileSync(appPath, 'utf8') };
}

/* ------------------------------------------------------------------ */
/* Dialog polyfill: jsdom ships HTMLDialogElement but not show/close.  */
/* ------------------------------------------------------------------ */
function patchDialog(window) {
  const HD = window.HTMLDialogElement;
  if (!HD) return;
  const proto = HD.prototype;
  if (typeof proto.show !== 'function') {
    proto.show = function show() {
      this.setAttribute('open', '');
    };
  }
  if (typeof proto.showModal !== 'function') {
    proto.showModal = function showModal() {
      this.setAttribute('open', '');
    };
  }
  if (typeof proto.close !== 'function') {
    proto.close = function close() {
      if (!this.hasAttribute('open')) return;
      this.removeAttribute('open');
      this.dispatchEvent(new window.Event('close'));
    };
  }
}

/**
 * Install a deterministic, monotonically increasing clock so that
 * `new Date()` / `Date.now()` calls the app makes produce distinct
 * timestamps in a controlled order (used by "newest first" assertions).
 */
function installControlledDate(window, startMs) {
  const RealDate = window.Date;
  let current = startMs === undefined ? RealDate.now() : startMs;
  class ControlledDate extends RealDate {
    constructor(...args) {
      if (args.length === 0) {
        super(current);
        current += 1;
      } else {
        super(...args);
      }
    }
    static now() {
      return current++;
    }
  }
  ControlledDate.UTC = RealDate.UTC;
  ControlledDate.parse = RealDate.parse;
  window.Date = ControlledDate;
}

/**
 * Build a jsdom document from index.html with the app script inlined.
 *
 * @param {object} [options]
 * @param {Record<string, string>} [options.seedStorage] localStorage entries to pre-populate
 * @param {number} [options.clockStart] epoch ms for the controlled Date (default: real now)
 */
export function createAppDom({ seedStorage = null, clockStart = undefined } = {}) {
  const { appPath, source } = readAppSource();
  let html = readFileSync(INDEX_HTML, 'utf8');
  if (source !== null) {
    // Inlining the app as a classic script mirrors the real browser load order.
    const safeSource = source.replaceAll('</script', '<\\/script');
    html = html.replace('<script src="app.js"></script>', `<script>${safeSource}</script>`);
  } else {
    html = html.replace('<script src="app.js"></script>', '');
  }

  const dom = new JSDOM(html, {
    url: 'http://localhost/',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    beforeParse(window) {
      patchDialog(window);
      if (clockStart !== undefined) installControlledDate(window, clockStart);
      if (seedStorage) {
        for (const [key, value] of Object.entries(seedStorage)) {
          window.localStorage.setItem(key, value);
        }
      }
    },
  });

  return {
    dom,
    window: dom.window,
    document: dom.window.document,
    appPath,
    hasApp: source !== null,
  };
}

/** Create the app and let DOMContentLoaded/init microtasks settle. */
export async function openApp(options = {}) {
  const ctx = createAppDom(options);
  await settle(ctx.window);
  return ctx;
}

/**
 * Guard used by integration tests: skips the test (with a clear message)
 * when app.js has not been delivered yet, so the suite stays runnable
 * during parallel swarm work and activates automatically once it lands.
 */
export function requireApp(t, ctx) {
  if (ctx.hasApp) return true;
  t.skip(`app.js not present at ${ctx.appPath} — integration suite runs once the frontend delivers it`);
  return false;
}

/** Give timers/events a chance to run. */
export function settle(window) {
  return new Promise((resolve) => window.setTimeout(resolve, 0));
}

/* ------------------------------------------------------------------ */
/* Selectors                                                           */
/* ------------------------------------------------------------------ */
export const SEL = {
  addBtn: '#add-task-btn',
  dialog: '#task-dialog',
  form: '#task-form',
  dialogTitle: '#dialog-title',
  title: '#task-title',
  notes: '#task-notes',
  due: '#task-due',
  titleError: '#task-title-error',
  saveBtn: '#dialog-save-btn',
  cancelBtn: '#dialog-cancel-btn',
  closeBtn: '#dialog-close-btn',
  list: '#task-list',
  item: '#task-list .task-item',
  empty: '#empty-state',
  search: '#search-input',
  sort: '#sort-select',
  clearCompleted: '#clear-completed-btn',
  summary: '#footer-summary',
  subtitle: '#date-subtitle',
};

const tab = (filter) => `.tab[data-filter="${filter}"]`;
const count = (filter) => `#count-${filter}`;
const priorityRadio = (value) => `input[name="priority"][value="${value}"]`;

/* ------------------------------------------------------------------ */
/* Dialog helpers                                                      */
/* ------------------------------------------------------------------ */
export const isDialogOpen = (doc) => doc.querySelector(SEL.dialog).hasAttribute('open');

export function openDialog(doc) {
  doc.querySelector(SEL.addBtn).click();
}

export function submitDialog(doc) {
  doc.querySelector(SEL.saveBtn).click();
}

export function cancelDialog(doc) {
  doc.querySelector(SEL.cancelBtn).click();
}

export function closeDialog(doc) {
  doc.querySelector(SEL.closeBtn).click();
}

export function setTitle(doc, value) {
  doc.querySelector(SEL.title).value = value;
}

export function setNotes(doc, value) {
  doc.querySelector(SEL.notes).value = value;
}

export function setDue(doc, value) {
  doc.querySelector(SEL.due).value = value;
}

export function setPriority(doc, value) {
  const radio = doc.querySelector(priorityRadio(value));
  radio.checked = true;
}

/** Drive the whole "add task" flow through the dialog UI. */
export function addTask(doc, { title, notes = '', due = '', priority = 'medium' } = {}) {
  openDialog(doc);
  setTitle(doc, title);
  if (notes) setNotes(doc, notes);
  if (due) setDue(doc, due);
  if (priority) setPriority(doc, priority);
  submitDialog(doc);
}

/* ------------------------------------------------------------------ */
/* Task list helpers                                                   */
/* ------------------------------------------------------------------ */
export const getItems = (doc) => [...doc.querySelectorAll(SEL.item)];

export const getVisibleItems = (doc) => getItems(doc).filter((li) => !li.hasAttribute('hidden'));

export const visibleTitles = (doc) => getVisibleItems(doc).map((li) => li.querySelector('.task-item__title').textContent);

export const itemTitle = (li) => li.querySelector('.task-item__title').textContent;

export const itemNotes = (li) => li.querySelector('.task-item__notes').textContent.trim();

export const itemDue = (li) => li.querySelector('.task-item__due').textContent.trim();

export const itemCreated = (li) => li.querySelector('.task-item__created').textContent.trim();

export function itemPriority(li) {
  const dot = li.querySelector('.priority-dot');
  const cls = [...dot.classList].find((c) => /^priority-dot--(low|medium|high)$/.test(c));
  return cls ? cls.replace('priority-dot--', '') : null;
}

export const isCompleted = (li) => li.querySelector('.task-item__toggle').checked;

export const toggleItem = (li) => li.querySelector('.task-item__toggle').click();

export const editItem = (li) => li.querySelector('.task-item__edit').click();

export const deleteItem = (li) => li.querySelector('.task-item__delete').click();

/** Find a rendered item by its exact title. */
export function itemByTitle(doc, title) {
  return getItems(doc).find((li) => itemTitle(li) === title) ?? null;
}

/* ------------------------------------------------------------------ */
/* Toolbar helpers                                                     */
/* ------------------------------------------------------------------ */
export const tabCount = (doc, filter) => doc.querySelector(count(filter)).textContent.trim();

export function selectFilter(doc, filter) {
  doc.querySelector(tab(filter)).click();
}

export function activeFilter(doc) {
  return doc.querySelector('.tab.is-active')?.getAttribute('data-filter') ?? null;
}

export function setSearch(doc, query) {
  const input = doc.querySelector(SEL.search);
  input.value = query;
  input.dispatchEvent(new doc.defaultView.Event('input', { bubbles: true }));
}

export function setSort(doc, value) {
  const select = doc.querySelector(SEL.sort);
  select.value = value;
  select.dispatchEvent(new doc.defaultView.Event('change', { bubbles: true }));
}

/* ------------------------------------------------------------------ */
/* Status helpers                                                      */
/* ------------------------------------------------------------------ */
export const summaryText = (doc) => doc.querySelector(SEL.summary).textContent.trim();

export const emptyVisible = (doc) => !doc.querySelector(SEL.empty).hasAttribute('hidden');

export const emptyTitle = (doc) => doc.querySelector('#empty-state-title').textContent.trim();

/* ------------------------------------------------------------------ */
/* Persistence helpers                                                 */
/* ------------------------------------------------------------------ */
export function snapshotStorage(window) {
  const out = {};
  for (let i = 0; i < window.localStorage.length; i += 1) {
    const key = window.localStorage.key(i);
    out[key] = window.localStorage.getItem(key);
  }
  return out;
}

/** Simulate a full page reload: fresh document, seeded with the saved storage. */
export async function reloadApp(ctx) {
  return openApp({ seedStorage: snapshotStorage(ctx.window) });
}

/** True if any localStorage value contains the given text (format-agnostic). */
export function storageContainsText(window, text) {
  for (let i = 0; i < window.localStorage.length; i += 1) {
    const raw = window.localStorage.getItem(window.localStorage.key(i));
    if (typeof raw === 'string' && raw.includes(text)) return true;
  }
  return false;
}
