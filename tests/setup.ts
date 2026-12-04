/**
 * Global test environment setup: jest-dom matchers, cleanup between tests,
 * localStorage isolation and the jsdom polyfills that React/Radix/shadcn
 * components expect in a jsdom environment.
 */
import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanupAppRoots } from './helpers/app-loader';

// ---- localStorage/sessionStorage ----------------------------------------
// Node >= 22 exposes an experimental global `localStorage` that shadows the
// jsdom implementation and is undefined without `--localstorage-file`. Install
// a deterministic Map-backed Storage whenever the environment's storage is
// missing or broken so persistence tests always have a working backend.
function makeStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => {
      map.clear();
    },
    getItem: (key: string) => (map.has(String(key)) ? (map.get(String(key)) as string) : null),
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    removeItem: (key: string) => {
      map.delete(String(key));
    },
    setItem: (key: string, value: string) => {
      map.set(String(key), String(value));
    },
  };
}

function ensureStorage(name: 'localStorage' | 'sessionStorage'): void {
  // Inspect the property descriptor instead of reading the value: Node >= 22
  // installs an experimental global `localStorage` accessor that logs a
  // warning and returns undefined without `--localstorage-file`. Replacing
  // it via defineProperty never triggers that accessor.
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, name);
  const existing = descriptor?.value as Storage | undefined;
  if (existing && typeof existing.getItem === 'function' && typeof existing.setItem === 'function') {
    return; // a working storage implementation is already present (jsdom)
  }
  const storage = makeStorage();
  try {
    Object.defineProperty(window, name, { value: storage, configurable: true, writable: true });
  } catch {
    (globalThis as unknown as Record<string, unknown>)[name] = storage;
  }
}

ensureStorage('localStorage');
ensureStorage('sessionStorage');

// ---- Timer bookkeeping ---------------------------------------------------
// UI interactions schedule long-lived timers (sonner toast auto-dismiss,
// Radix/animation fallbacks). A timer firing after the test environment has
// torn down triggers React commits against a dead DOM — "window is not
// defined" / "node to be removed is not a child" uncaught exceptions. Track
// every timer scheduled through the jsdom window and clear the outstanding
// ones at the end of each test (after the React roots are unmounted).
const scheduledTimeouts = new Set<ReturnType<typeof setTimeout>>();
const scheduledIntervals = new Set<ReturnType<typeof setInterval>>();

const originalSetTimeout = window.setTimeout.bind(window) as (
  handler: unknown,
  timeout?: unknown,
  ...args: unknown[]
) => ReturnType<typeof setTimeout>;
const originalClearTimeout = window.clearTimeout.bind(window);
const originalSetInterval = window.setInterval.bind(window) as (
  handler: unknown,
  timeout?: unknown,
  ...args: unknown[]
) => ReturnType<typeof setInterval>;
const originalClearInterval = window.clearInterval.bind(window);

window.setTimeout = ((handler: TimerHandler, timeout?: number, ...args: unknown[]) => {
  const id = originalSetTimeout(handler, timeout, ...args);
  scheduledTimeouts.add(id);
  return id;
}) as typeof window.setTimeout;

window.clearTimeout = ((id?: Parameters<typeof clearTimeout>[0]) => {
  scheduledTimeouts.delete(id as ReturnType<typeof setTimeout>);
  originalClearTimeout(id);
}) as typeof window.clearTimeout;

window.setInterval = ((handler: TimerHandler, timeout?: number, ...args: unknown[]) => {
  const id = originalSetInterval(handler, timeout, ...args);
  scheduledIntervals.add(id);
  return id;
}) as typeof window.setInterval;

window.clearInterval = ((id?: Parameters<typeof clearInterval>[0]) => {
  scheduledIntervals.delete(id as ReturnType<typeof setInterval>);
  originalClearInterval(id);
}) as typeof window.clearInterval;

/** Wait turns of Node's setImmediate queue (React schedules its concurrent
 * commits and passive-effect flushes there). Under coverage each commit is
 * slower, so the scheduler's ~5ms per-turn budget yields and re-schedules —
 * a handful of turns is not enough; interleave macrotasks and be generous. */
async function drainReactWork(turns: number): Promise<void> {
  for (let i = 0; i < turns; i += 1) {
    await new Promise<void>((resolve) => setImmediate(resolve));
    if (i % 2 === 0) await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
}

// ---- DOM teardown safety -------------------------------------------------
// When a test unmount races React's scheduler, React can commit a portal
// deletion twice (once in the synchronous unmount flush, once in a queued
// transition commit): the second `removeChild` targets an already-removed
// node, and jsdom throws NotFoundError where browsers never observe the
// case. Make removal idempotent so an already-absent child is a no-op.
{
  const originalRemoveChild = window.Node.prototype.removeChild;
  window.Node.prototype.removeChild = function removeChild(this: Node, child: Node) {
    if (!this.contains(child)) return child;
    return originalRemoveChild.call(this, child);
  };
}

afterEach(async () => {
  // Let pending concurrent React work (transitions, tooltip/dialog exit
  // effects, toast updates, passive effects) commit while the DOM is still
  // intact. Committing after <body> is wiped throws "NotFoundError: node to
  // be removed is not a child of this node", and a flush scheduled past the
  // end of the file throws "window is not defined" once jsdom is gone.
  await drainReactWork(16);
  await cleanupAppRoots();
  // Anything the unmount itself queued fires now, still before the wipe.
  await drainReactWork(6);
  for (const id of scheduledTimeouts) originalClearTimeout(id);
  for (const id of scheduledIntervals) originalClearInterval(id);
  scheduledTimeouts.clear();
  scheduledIntervals.clear();
  window.localStorage.clear();
  window.sessionStorage.clear();
  // Radix layers (Dialog, AlertDialog, Select) set inline styles on <body>
  // while open; since tests unmount by detaching the DOM, reset them here.
  document.body.removeAttribute('style');
  document.documentElement.removeAttribute('style');
  document.body.innerHTML = '';
  // One last settle after the wipe: anything React queued during the wipe
  // must fire while the jsdom globals still exist.
  await drainReactWork(2);
  await new Promise<void>((resolve) => setTimeout(resolve, 25));
});

// ---- jsdom polyfills -----------------------------------------------------

if (typeof window.matchMedia !== 'function') {
  window.matchMedia = (query: string): MediaQueryList =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList;
}

if (typeof window.ResizeObserver !== 'function') {
  window.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
}

if (typeof window.PointerEvent !== 'function') {
  window.PointerEvent = class PointerEvent extends MouseEvent {
    readonly pointerId: number;
    readonly pointerType: string;
    constructor(type: string, params: PointerEventInit = {}) {
      super(type, params);
      this.pointerId = params.pointerId ?? 0;
      this.pointerType = params.pointerType ?? 'mouse';
    }
  } as unknown as typeof PointerEvent;
}

const elementPrototype = window.HTMLElement?.prototype;
if (elementPrototype) {
  elementPrototype.scrollIntoView ??= function scrollIntoView() {};
  elementPrototype.hasPointerCapture ??= function hasPointerCapture() {
    return false;
  };
  elementPrototype.setPointerCapture ??= function setPointerCapture() {};
  elementPrototype.releasePointerCapture ??= function releasePointerCapture() {};
}

if (typeof window.HTMLDialogElement === 'undefined') {
  // Very old jsdom versions only; modern jsdom ships showModal/close.
  Object.defineProperty(window, 'HTMLDialogElement', {
    value: window.HTMLElement,
  });
}
