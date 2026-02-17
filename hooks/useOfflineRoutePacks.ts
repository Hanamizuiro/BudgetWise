import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/services/supabase";
import { logger } from "@/utils/logger";
import {
  DownloadRoutePackResult,
  downloadOfflineRoutePack,
  getOfflineRouteZones,
  getRoutePackEstimate,
  getRoutePackProgress,
  isRoutePackDownloaded,
  OfflineRouteZone,
  deleteOfflineRoutePack,
} from "@/services/offlineRoutePacks";
import { OfflinePackProgress } from "@/services/offlineMaps";

type RoutePackStatus = {
  zoneId: string;
  isDownloaded: boolean;
  isDownloading: boolean;
  progress: number;
  state: OfflinePackProgress["state"] | null;
  error: string | null;
};

export interface UseOfflineRoutePacksReturn {
  zones: OfflineRouteZone[];
  statuses: Record<string, RoutePackStatus>;
  estimates: Record<string, { tiles: number; sizeMB: number }>;
  downloadZone: (zoneId: string) => Promise<DownloadRoutePackResult>;
  deleteZone: (zoneId: string) => Promise<DownloadRoutePackResult>;
  refresh: () => Promise<void>;
}

function emptyStatus(zoneId: string): RoutePackStatus {
  return {
    zoneId,
    isDownloaded: false,
    isDownloading: false,
    progress: 0,
    state: null,
    error: null,
  };
}

export function useOfflineRoutePacks(): UseOfflineRoutePacksReturn {
  const zones = useMemo(() => getOfflineRouteZones(), []);
  const [statuses, setStatuses] = useState<Record<string, RoutePackStatus>>(() =>
    Object.fromEntries(zones.map((zone) => [zone.id, emptyStatus(zone.id)])),
  );

  const estimates = useMemo(
    () =>
      Object.fromEntries(
        zones.map((zone) => [zone.id, getRoutePackEstimate(zone.id)]),
      ),
    [zones],
  );

  const refresh = useCallback(async () => {
    const updates = await Promise.all(
      zones.map(async (zone) => {
        const [downloaded, progress] = await Promise.all([
          isRoutePackDownloaded(zone.id),
          getRoutePackProgress(zone.id),
        ]);

        return {
          zoneId: zone.id,
          status: {
            zoneId: zone.id,
            isDownloaded: downloaded,
            isDownloading: progress?.state === "active",
            progress: progress?.percentage ?? 0,
            state: progress?.state ?? null,
            error: null,
          } satisfies RoutePackStatus,
        };
      }),
    );

    setStatuses((current) => {
      const next = { ...current };
      updates.forEach(({ zoneId, status }) => {
        next[zoneId] = { ...current[zoneId], ...status };
      });
      return next;
    });
  }, [zones]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const getCurrentUserId = useCallback(async (): Promise<string | null> => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      return user?.id ?? null;
    } catch (error) {
      logger.warn("[useOfflineRoutePacks] Failed to load auth user:", error);
      return null;
    }
  }, []);

  const downloadZone = useCallback(
    async (zoneId: string): Promise<DownloadRoutePackResult> => {
      setStatuses((current) => ({
        ...current,
        [zoneId]: {
          ...(current[zoneId] || emptyStatus(zoneId)),
          isDownloading: true,
          state: "active",
          error: null,
        },
      }));

      const userId = await getCurrentUserId();
      const result = await downloadOfflineRoutePack(
        zoneId,
        userId,
        (progress) => {
          setStatuses((current) => ({
            ...current,
            [zoneId]: {
              ...(current[zoneId] || emptyStatus(zoneId)),
              isDownloading: progress.state === "active",
              isDownloaded: progress.state === "complete",
              progress: progress.percentage,
              state: progress.state,
              error: null,
            },
          }));
        },
      );

      if (!result.success) {
        setStatuses((current) => ({
          ...current,
          [zoneId]: {
            ...(current[zoneId] || emptyStatus(zoneId)),
            isDownloading: false,
            error: result.error || "Download failed",
          },
        }));
      }

      await refresh();
      return result;
    },
    [getCurrentUserId, refresh],
  );

  const deleteZone = useCallback(
    async (zoneId: string): Promise<DownloadRoutePackResult> => {
      const result = await deleteOfflineRoutePack(zoneId);
      if (!result.success) {
        setStatuses((current) => ({
          ...current,
          [zoneId]: {
            ...(current[zoneId] || emptyStatus(zoneId)),
            error: result.error || "Delete failed",
          },
        }));
      }
      await refresh();
      return result;
    },
    [refresh],
  );

  return {
    zones,
    statuses,
    estimates,
    downloadZone,
    deleteZone,
    refresh,
  };
}

export default useOfflineRoutePacks;
