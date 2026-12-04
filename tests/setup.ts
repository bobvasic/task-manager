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

afterEach(async () => {
  await cleanupAppRoots();
  window.localStorage.clear();
  window.sessionStorage.clear();
  // Radix layers (Dialog, AlertDialog, Select) set inline styles on <body>
  // while open; since tests unmount by detaching the DOM, reset them here.
  document.body.removeAttribute('style');
  document.documentElement.removeAttribute('style');
  document.body.innerHTML = '';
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
