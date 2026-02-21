import { useEffect } from "react";
import { logger } from "@/utils/logger";

type UseJsThreadStallProfilerOptions = {
  enabled?: boolean;
  sampleIntervalMs?: number;
  stallThresholdMs?: number;
};

/**
 * Dev-oriented JS thread stall profiler.
 * Detects event-loop lag spikes that usually indicate synchronous blocking work.
 */
export function useJsThreadStallProfiler(
  label: string,
  options: UseJsThreadStallProfilerOptions = {},
): void {
  const {
    enabled = __DEV__,
    sampleIntervalMs = 250,
    stallThresholdMs = 120,
  } = options;

  useEffect(() => {
    if (!enabled) return;

    let lastTick = Date.now();
    const timer = setInterval(() => {
      const now = Date.now();
      const driftMs = now - lastTick - sampleIntervalMs;
      if (driftMs > stallThresholdMs) {
        logger.warn(
          `[Perf][JSStall] ${label} stalled for ${Math.round(driftMs)}ms`,
        );
      }
      lastTick = now;
    }, sampleIntervalMs);

    return () => {
      clearInterval(timer);
    };
  }, [enabled, label, sampleIntervalMs, stallThresholdMs]);
}

