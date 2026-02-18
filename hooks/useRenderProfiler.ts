import { useEffect, useRef } from "react";
import { logger } from "@/utils/logger";

/**
 * Dev-only render profiler for heavy screens.
 * Logs every N renders to highlight screens that keep repainting.
 */
export function useRenderProfiler(screenName: string, logEvery: number = 10): void {
  const renderCountRef = useRef(0);

  renderCountRef.current += 1;

  useEffect(() => {
    if (!__DEV__) return;
    if (renderCountRef.current % logEvery !== 0) return;
    logger.log(
      `[RenderProfiler] ${screenName} rendered ${renderCountRef.current} times`,
    );
  });
}

