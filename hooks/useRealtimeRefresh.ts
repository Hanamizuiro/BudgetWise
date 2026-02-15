import { useRealtimeStore } from "@/stores/realtimeStore";
import { useEffect, useMemo, useRef } from "react";

type UseRealtimeRefreshOptions = {
  tables: string[];
  onRefresh: () => void;
  enabled?: boolean;
  debounceMs?: number;
  skipInitial?: boolean;
};

/**
 * Triggers a debounced refresh callback when any listed table receives
 * real-time events from the centralized realtime store.
 */
export const useRealtimeRefresh = ({
  tables,
  onRefresh,
  enabled = true,
  debounceMs = 250,
  skipInitial = true,
}: UseRealtimeRefreshOptions) => {
  const hasMountedRef = useRef(false);
  const refreshTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const normalizedTables = useMemo(
    () => Array.from(new Set(tables)).sort(),
    [tables],
  );
  const tablesKey = useMemo(() => normalizedTables.join("|"), [normalizedTables]);

  const eventVersion = useRealtimeStore((state) => {
    if (!tablesKey) return 0;
    return normalizedTables.reduce(
      (total, table) => total + (state.tableEventVersions[table] || 0),
      0,
    );
  });

  useEffect(() => {
    if (!enabled || !tablesKey) return;

    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      if (skipInitial) return;
    }

    if (eventVersion === 0) return;

    if (refreshTimeoutRef.current) {
      clearTimeout(refreshTimeoutRef.current);
    }

    refreshTimeoutRef.current = setTimeout(() => {
      onRefresh();
    }, debounceMs);

    return () => {
      if (refreshTimeoutRef.current) {
        clearTimeout(refreshTimeoutRef.current);
        refreshTimeoutRef.current = null;
      }
    };
  }, [enabled, tablesKey, eventVersion, onRefresh, debounceMs, skipInitial]);
};

