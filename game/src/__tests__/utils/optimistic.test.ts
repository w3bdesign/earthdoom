import { applyOptimistic } from "@/utils/optimistic";

const makeProc = <T>(initial: T | undefined) => {
  let data = initial;
  return {
    cancel: vi.fn().mockResolvedValue(undefined),
    getData: () => data,
    setData: (
      _input: unknown,
      updater: (old: T | undefined) => T | undefined,
    ) => {
      data = updater(data);
    },
    read: () => data,
  };
};

describe("applyOptimistic", () => {
  it("cancels in-flight fetches, applies the update and can roll back", async () => {
    const proc = makeProc({ items: [1, 2, 3] });
    const rollback = await applyOptimistic(proc, { nick: "a" }, (old) => ({
      items: old.items.filter((n) => n !== 2),
    }));

    expect(proc.cancel).toHaveBeenCalledWith({ nick: "a" });
    expect(proc.read()).toEqual({ items: [1, 3] });

    rollback();
    expect(proc.read()).toEqual({ items: [1, 2, 3] });
  });

  it("leaves an empty cache entry alone", async () => {
    const proc = makeProc<{ items: number[] }>(undefined);
    await applyOptimistic(proc, {}, () => ({ items: [9] }));
    expect(proc.read()).toBeUndefined();
  });
});
