/**
 * useOfflineMaps Hook
 *
 * Manages offline map pack downloads, progress tracking,
 * and storage for the BSU campus area.
 *
 * Features:
 * - Download/pause/resume/delete offline packs
 * - Progress tracking with callbacks
 * - Storage size estimation
 * - Pack status queries
 */

import {
  BSU_PACK_NAME,
  deleteBSUCampus,
  downloadBSUCampus,
  getBSUDownloadInfo,
  getBSUPackProgress,
  getOfflinePacks,
  isBSUPackDownloaded,
  MAP_STYLES,
  OfflinePack,
  OfflinePackProgress,
  pauseDownload,
  resumeDownload,
} from "@/services/offlineMaps";
import { logger } from "@/utils/logger";
import { useCallback, useEffect, useState } from "react";

export interface UseOfflineMapsReturn {
  /** Whether BSU campus pack is downloaded */
  isDownloaded: boolean;
  /** Whether currently downloading */
  isDownloading: boolean;
  /** Download progress (0-100) */
  progress: number;
  /** Current download state */
  downloadState: OfflinePackProgress["state"] | null;
  /** All offline packs */
  packs: OfflinePack[];
  /** Estimated download size in MB */
  estimatedSizeMB: number;
  /** Start downloading BSU campus */
  downloadBSU: (styleURL?: string) => Promise<void>;
  /** Pause current download */
  pause: () => Promise<void>;
  /** Resume paused download */
  resume: () => Promise<void>;
  /** Delete BSU campus pack */
  deleteBSU: () => Promise<void>;
  /** Refresh pack status */
  refresh: () => Promise<void>;
  /** Error message if any */
  error: string | null;
}

/**
 * Hook for managing offline map downloads
 *
 * @example
 * ```tsx
 * const {
 *   isDownloaded,
 *   isDownloading,
 *   progress,
 *   downloadBSU,
 *   deleteBSU,
 * } = useOfflineMaps();
 *
 * return (
 *   <Button
 *     onPress={isDownloaded ? deleteBSU : downloadBSU}
 *     title={isDownloaded ? "Delete Offline Map" : "Download Campus Map"}
 *   />
 * );
 * ```
 */
export function useOfflineMaps(): UseOfflineMapsReturn {
  const [isDownloaded, setIsDownloaded] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [downloadState, setDownloadState] = useState<
    OfflinePackProgress["state"] | null
  >(null);
  const [packs, setPacks] = useState<OfflinePack[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Get estimated download size
  const estimatedSizeMB = getBSUDownloadInfo().sizeMB;

  // Refresh pack status
  const refresh = useCallback(async () => {
    try {
      const [downloaded, currentProgress, allPacks] = await Promise.all([
        isBSUPackDownloaded(),
        getBSUPackProgress(),
        getOfflinePacks(),
      ]);

      setIsDownloaded(downloaded);
      setProgress(currentProgress);
      setPacks(allPacks);

      // Update download state from pack info
      const bsuPack = allPacks.find((p) => p.name === BSU_PACK_NAME);
      if (bsuPack) {
        setDownloadState(bsuPack.status.state);
        setIsDownloading(bsuPack.status.state === "active");
      } else {
        setDownloadState(null);
        setIsDownloading(false);
      }

      setError(null);
    } catch (err) {
      logger.error("[useOfflineMaps] Refresh error:", err);
      setError(err instanceof Error ? err.message : "Failed to check status");
    }
  }, []);

  // Initial load
  useEffect(() => {
    refresh();
  }, [refresh]);

  // Download BSU campus
  const downloadBSU = useCallback(
    async (styleURL: string = MAP_STYLES.streets) => {
      setError(null);
      setIsDownloading(true);
      setProgress(0);

      logger.log("[useOfflineMaps] Starting BSU campus download");

      const result = await downloadBSUCampus((progressUpdate) => {
        setProgress(progressUpdate.percentage);
        setDownloadState(progressUpdate.state);

        if (progressUpdate.state === "complete") {
          setIsDownloading(false);
          setIsDownloaded(true);
          logger.log("[useOfflineMaps] Download complete!");
        }
      }, styleURL);

      if (!result.success) {
        setError(result.error || "Download failed");
        setIsDownloading(false);
        logger.error("[useOfflineMaps] Download failed:", result.error);
      }
    },
    [],
  );

  // Pause download
  const pause = useCallback(async () => {
    const result = await pauseDownload(BSU_PACK_NAME);
    if (result.success) {
      setIsDownloading(false);
      setDownloadState("inactive");
    } else {
      setError(result.error || "Failed to pause");
    }
  }, []);

  // Resume download
  const resume = useCallback(async () => {
    const result = await resumeDownload(BSU_PACK_NAME);
    if (result.success) {
      setIsDownloading(true);
      setDownloadState("active");
    } else {
      setError(result.error || "Failed to resume");
    }
  }, []);

  // Delete BSU campus pack
  const deleteBSU = useCallback(async () => {
    setError(null);

    const result = await deleteBSUCampus();
    if (result.success) {
      setIsDownloaded(false);
      setProgress(0);
      setDownloadState(null);
      await refresh();
      logger.log("[useOfflineMaps] BSU pack deleted");
    } else {
      setError(result.error || "Failed to delete");
      logger.error("[useOfflineMaps] Delete failed:", result.error);
    }
  }, [refresh]);

  return {
    isDownloaded,
    isDownloading,
    progress,
    downloadState,
    packs,
    estimatedSizeMB,
    downloadBSU,
    pause,
    resume,
    deleteBSU,
    refresh,
    error,
  };
}

export default useOfflineMaps;
