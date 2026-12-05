import { useCallback, useEffect, useState } from "react";

/**
 * Counts down `seconds` from mount and from each restart. Works from a fixed end
 * time, so a late or skipped tick never stretches the wait.
 */
export const useCooldown = (seconds: number) => {
  const [endsAt, setEndsAt] = useState(() => Date.now() + seconds * 1000);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (Date.now() >= endsAt) return;
    const timer = setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (time >= endsAt) clearInterval(timer);
    }, 250);
    return () => clearInterval(timer);
  }, [endsAt]);

  const restart = useCallback(() => {
    const time = Date.now();
    setNow(time);
    setEndsAt(time + seconds * 1000);
  }, [seconds]);

  const secondsLeft = Math.max(0, Math.ceil((endsAt - now) / 1000));
  return [secondsLeft, restart] as const;
};
