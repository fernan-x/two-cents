import '@testing-library/jest-dom/vitest';
import 'fake-indexeddb/auto';

import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

// Tests read the app in French, its first language.
Object.defineProperty(navigator, 'languages', { value: ['fr-FR'], configurable: true });

afterEach(() => cleanup());

/** jsdom has no layout: tests choose the width with `setWidth`. */
let width = 375;
const listeners = new Set<() => void>();
export function setWidth(value: number): void {
  width = value;
  listeners.forEach((l) => l());
}
afterEach(() => setWidth(375));

window.matchMedia = ((query: string) => {
  const min = /min-width:\s*(\d+)rem/.exec(query);
  const matches = () => (min ? width >= Number(min[1]) * 16 : false);
  return {
    get matches() {
      return matches();
    },
    media: query,
    addEventListener: (_: string, l: () => void) => listeners.add(l),
    removeEventListener: (_: string, l: () => void) => listeners.delete(l),
  };
}) as unknown as typeof window.matchMedia;

window.scrollTo = vi.fn() as never;
Element.prototype.scrollIntoView = vi.fn();
Element.prototype.hasPointerCapture = vi.fn(() => false);
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

/** Web Locks, which jsdom lacks: exclusive, in order of request, shared by the "tabs" of a test. */
const tails = new Map<string, Promise<unknown>>();
Object.defineProperty(navigator, 'locks', {
  configurable: true,
  value: {
    request: (name: string, work: () => Promise<unknown>) => {
      const run = (tails.get(name) ?? Promise.resolve()).then(work);
      tails.set(
        name,
        run.catch(() => undefined),
      );
      return run;
    },
  },
});
