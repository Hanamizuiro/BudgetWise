import { useEffect, useRef } from "react";
import { logger } from "@/utils/logger";

/**
 * Dev-only render profiler for heavy screens.
 * Logs every N renders to highlight screens that keep repainting.
 */
export function useRenderProfiler(
  screenName: string,
  logEvery: number = 10,
  trackedValues?: Record<string, unknown>,
): void {
  const renderCountRef = useRef(0);
  const prevTrackedValuesRef = useRef<Record<string, unknown> | null>(null);

  renderCountRef.current += 1;

  useEffect(() => {
    if (!__DEV__) return;
    if (renderCountRef.current % logEvery !== 0) return;

    let changedKeys: string[] = [];
    if (trackedValues) {
      const prev = prevTrackedValuesRef.current;
      if (prev) {
        changedKeys = Object.keys(trackedValues).filter(
          (key) => prev[key] !== trackedValues[key],
        );
      }
      prevTrackedValuesRef.current = trackedValues;
    }

    logger.log(
      `[RenderProfiler] ${screenName} rendered ${renderCountRef.current} times`,
      changedKeys.length > 0 ? { changedKeys } : undefined,
    );
  }, [logEvery, screenName, trackedValues]);
}
