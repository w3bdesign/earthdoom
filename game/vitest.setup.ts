import "@testing-library/jest-dom/vitest";

// Mock matchMedia for react-hot-toast
Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: vi.fn().mockImplementation((query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

// jsdom has no showModal/close: a minimal stand-in that opens, moves focus in, and on
// close gives focus back and fires `close`, as browsers do.
const openers = new WeakMap<HTMLDialogElement, Element | null>();
HTMLDialogElement.prototype.showModal = function () {
  openers.set(this, document.activeElement);
  this.open = true;
  this.querySelector<HTMLElement>("a, button, input")?.focus();
};
HTMLDialogElement.prototype.close = function () {
  if (!this.open) return;
  this.open = false;
  const opener = openers.get(this);
  if (opener instanceof HTMLElement) opener.focus();
  this.dispatchEvent(new Event("close"));
};

// Testing Library's waitFor/findBy only advance fake timers when they see a
// global `jest`. Point that hook at Vitest so tests using vi.useFakeTimers()
// behave as they did under Jest.
(
  globalThis as unknown as {
    jest: { advanceTimersByTime: (ms: number) => void };
  }
).jest = {
  advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms),
};
