"use client";

import { useCallback, useEffect, useLayoutEffect, useRef } from "react";

const useCommitEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

// Timers and native listeners keep one subscription while reading the latest committed state.
export function useLatestEvent<Args extends unknown[], Result>(handler: (...args: Args) => Result) {
  const latest = useRef(handler);
  useCommitEffect(() => {
    latest.current = handler;
  }, [handler]);
  return useCallback((...args: Args) => latest.current(...args), []);
}
