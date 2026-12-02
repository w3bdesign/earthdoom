/**
 * The slice of tRPC's `useUtils()` procedure helpers an optimistic update needs.
 * Keeping it structural lets components pass `utils.paMail.getAllMailByNick` directly.
 */
interface CachedProcedure<TInput, TData> {
  cancel: (input: TInput) => Promise<void>;
  getData: (input: TInput) => TData | undefined;
  setData: (
    input: TInput,
    updater: (old: TData | undefined) => TData | undefined,
  ) => void;
}

/**
 * Applies `update` to a cached query right away and returns a function that puts
 * the previous data back (call it when the mutation fails).
 *
 * In-flight fetches for the query are cancelled first so they cannot overwrite the
 * optimistic value with stale server data.
 */
export async function applyOptimistic<TInput, TData>(
  procedure: CachedProcedure<TInput, TData>,
  input: TInput,
  update: (old: TData) => TData,
): Promise<() => void> {
  await procedure.cancel(input);
  const previous = procedure.getData(input);
  procedure.setData(input, (old) => (old ? update(old) : old));
  return () => procedure.setData(input, () => previous);
}
