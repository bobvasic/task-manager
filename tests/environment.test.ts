/**
 * Harness sanity tests. These always run and prove that the test
 * environment (jsdom, jest-dom matchers, user-event, isolation helpers)
 * is functional even before the app implementation exists.
 */
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

describe('test environment', () => {
  it('provides a DOM and jest-dom matchers', () => {
    expect(document.body).toBeInTheDocument();
    expect(document.createElement('div')).toBeInstanceOf(HTMLDivElement);
  });

  it('provides localStorage and sessionStorage', () => {
    window.localStorage.setItem('probe', '1');
    expect(window.localStorage.getItem('probe')).toBe('1');
    window.sessionStorage.setItem('probe', '2');
    expect(window.sessionStorage.getItem('probe')).toBe('2');
  });

  it('isolates localStorage between tests (setup clears it after each test)', () => {
    expect(window.localStorage.getItem('leaked-from-previous-test')).toBeNull();
    window.localStorage.setItem('leaked-from-previous-test', 'oops');
  });

  it('polyfills the APIs radix/shadcn components rely on', () => {
    expect(typeof window.matchMedia).toBe('function');
    expect(typeof window.ResizeObserver).toBe('function');
    expect(typeof window.PointerEvent).toBe('function');
    expect(typeof document.createElement('div').scrollIntoView).toBe('function');
  });

  it('lets user-event interact with DOM elements', async () => {
    const user = userEvent.setup();
    let clicks = 0;
    const button = document.createElement('button');
    button.textContent = 'click me';
    button.addEventListener('click', () => {
      clicks += 1;
    });
    document.body.appendChild(button);

    await user.click(button);
    expect(clicks).toBe(1);
  });
});
