import { act, renderHook } from "@testing-library/react";

import { useCooldown } from "@/app/(auth)/login/[[...index]]/useCooldown";

describe("useCooldown", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("counts down to zero and then stops ticking", () => {
    const { result } = renderHook(() => useCooldown(2));
    expect(result.current[0]).toBe(2);

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current[0]).toBe(1);

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current[0]).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("starts no timer when the cooldown has already run out", () => {
    const setIntervalSpy = vi.spyOn(globalThis, "setInterval");
    const { result } = renderHook(() => useCooldown(0));

    expect(result.current[0]).toBe(0);
    expect(setIntervalSpy).not.toHaveBeenCalled();
    setIntervalSpy.mockRestore();
  });

  it("restarts the full wait from the current time", () => {
    const { result } = renderHook(() => useCooldown(3));
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(result.current[0]).toBe(0);

    act(() => {
      result.current[1]();
    });
    expect(result.current[0]).toBe(3);

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current[0]).toBe(2);
  });

  it("clears its timer on unmount", () => {
    const { unmount } = renderHook(() => useCooldown(5));
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
