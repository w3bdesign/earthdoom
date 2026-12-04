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
