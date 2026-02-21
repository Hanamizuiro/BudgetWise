/**
 * Offline Map Settings Component
 *
 * UI for downloading, managing, and displaying offline map pack status.
 * Shows download progress, storage info, and delete options.
 */

import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { useOfflineMaps } from "@/hooks/useOfflineMaps";
import { useOfflineRoutePacks } from "@/hooks/useOfflineRoutePacks";
import { getLastSyncTime } from "@/services/offlineCache";
import { haptics } from "@/utils/haptics";
import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, StyleSheet, Text, View } from "react-native";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";

interface OfflineMapSettingsProps {
  /** Whether the component is in a compact mode */
  compact?: boolean;
}

/**
 * Progress bar component
 */
const ProgressBar: React.FC<{
  progress: number;
  color: string;
  backgroundColor: string;
}> = ({ progress, color, backgroundColor }) => {
  const width = useSharedValue(progress);

  React.useEffect(() => {
    width.value = withSpring(progress, { damping: 15 });
  }, [progress, width]);

  const animatedStyle = useAnimatedStyle(() => ({
    width: `${width.value}%`,
  }));

  return (
    <View style={[styles.progressBar, { backgroundColor }]}>
      <Animated.View
        style={[styles.progressFill, { backgroundColor: color }, animatedStyle]}
      />
    </View>
  );
};

/**
 * Offline Map Settings Component
 */
const OfflineMapSettings: React.FC<OfflineMapSettingsProps> = ({
  compact = false,
}) => {
  const { theme } = useTheme();
  const {
    isDownloaded,
    isDownloading,
    progress,
    downloadState,
    estimatedSizeMB,
    downloadBSU,
    pause,
    resume,
    deleteBSU,
    error,
    refresh,
  } = useOfflineMaps();

  const [isDeleting, setIsDeleting] = useState(false);
  const [selectedZoneId, setSelectedZoneId] = useState<string>("core");
  const [isDeletingRoutePack, setIsDeletingRoutePack] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState<number | null>(null);
  const {
    zones,
    statuses,
    estimates,
    downloadZone,
    deleteZone,
    refresh: refreshRoutePacks,
  } = useOfflineRoutePacks();

  const selectedZone = zones.find((zone) => zone.id === selectedZoneId) || zones[0];
  const selectedStatus = selectedZone
    ? statuses[selectedZone.id]
    : undefined;
  const selectedEstimate = selectedZone
    ? estimates[selectedZone.id]
    : { sizeMB: 0, tiles: 0 };

  const refreshSyncMeta = useCallback(async () => {
    const lastSync = await getLastSyncTime();
    setLastSyncAt(lastSync);
  }, []);

  useEffect(() => {
    void refreshSyncMeta();
  }, [refreshSyncMeta]);

  const fallbackEstimatedMB =
    (isDownloaded ? estimatedSizeMB : 0) +
    zones.reduce(
      (sum, zone) =>
        sum + (statuses[zone.id]?.isDownloaded ? estimates[zone.id].sizeMB : 0),
      0,
    );

  const downloadedPacksCount =
    Number(isDownloaded) +
    zones.filter((zone) => statuses[zone.id]?.isDownloaded).length;

  const totalDownloadedMB = (() => {
    const routeZonesMb = zones.reduce(
      (sum, zone) =>
        sum + (statuses[zone.id]?.isDownloaded ? estimates[zone.id].sizeMB : 0),
      0,
    );
    const bsuMb = isDownloaded ? estimatedSizeMB : 0;
    const total = bsuMb + routeZonesMb;
    return total > 0 ? total : fallbackEstimatedMB;
  })();

  const lastSyncText = useMemo(() => {
    if (!lastSyncAt) return "Not synced yet";
    const now = Date.now();
    const minutes = Math.max(1, Math.floor((now - lastSyncAt) / 60000));
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  }, [lastSyncAt]);

  // Handle download button press
  const handleDownload = useCallback(async () => {
    haptics.light();
    await downloadBSU();
    await refreshSyncMeta();
  }, [downloadBSU, refreshSyncMeta]);

  const handleDownloadRoutePack = useCallback(async () => {
    if (!selectedZone) return;
    haptics.light();
    await downloadZone(selectedZone.id);
    await refreshSyncMeta();
  }, [downloadZone, refreshSyncMeta, selectedZone]);

  // Handle pause/resume
  const handlePauseResume = useCallback(async () => {
    haptics.light();
    if (isDownloading) {
      await pause();
    } else if (downloadState === "inactive") {
      await resume();
    }
  }, [isDownloading, downloadState, pause, resume]);

  // Handle delete with confirmation
  const handleDelete = useCallback(async () => {
    haptics.warning();
    Alert.alert(
      "Delete Offline Map",
      "Are you sure you want to delete the downloaded campus map? You'll need an internet connection to view the map.",
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            setIsDeleting(true);
            await deleteBSU();
            await refreshSyncMeta();
            setIsDeleting(false);
          },
        },
      ],
    );
  }, [deleteBSU, refreshSyncMeta]);

  const handleDeleteRoutePack = useCallback(async () => {
    if (!selectedZone) return;
    haptics.warning();
    Alert.alert(
      "Delete Offline Route Pack",
      `Delete ${selectedZone.name} route pack and its saved map tiles?`,
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            setIsDeletingRoutePack(true);
            await deleteZone(selectedZone.id);
            await refreshSyncMeta();
            setIsDeletingRoutePack(false);
          },
        },
      ],
    );
  }, [deleteZone, refreshSyncMeta, selectedZone]);

  // Get status text
  const getStatusText = () => {
    if (isDeleting) return "Deleting...";
    if (error) return `Error: ${error}`;
    if (isDownloading) return `Downloading... ${Math.round(progress)}%`;
    if (downloadState === "inactive") return "Paused";
    if (isDownloaded) return "Downloaded";
    return "Not downloaded";
  };

  // Get status color
  const getStatusColor = () => {
    if (error) return theme.colors.error;
    if (isDownloaded) return theme.colors.success;
    if (isDownloading) return theme.colors.primary;
    return theme.colors.textSecondary;
  };

  if (compact) {
    // Compact mode for quick toggle
    return (
      <SimplePressable
        style={[
          styles.compactContainer,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
          },
        ]}
        onPress={isDownloaded ? handleDelete : handleDownload}
        disabled={isDownloading || isDeleting}
      >
        <Ionicons
          name={isDownloaded ? "cloud-done" : "cloud-download"}
          size={20}
          color={isDownloaded ? theme.colors.success : theme.colors.primary}
        />
        <Text
          style={[styles.compactText, { color: theme.colors.text }]}
          numberOfLines={1}
        >
          {isDownloaded ? "Offline Ready" : "Download Map"}
        </Text>
        {isDownloading ? (
          <ActivityIndicator size="small" color={theme.colors.primary} />
        ) : null}
      </SimplePressable>
    );
  }

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
        },
      ]}
    >
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View
            style={[
              styles.iconContainer,
              { backgroundColor: theme.colors.primary + "15" },
            ]}
          >
            <Ionicons name="map" size={24} color={theme.colors.primary} />
          </View>
          <View style={styles.headerText}>
            <Text style={[styles.title, { color: theme.colors.text }]}>
              Offline Campus Map
            </Text>
            <Text style={[styles.subtitle, { color: getStatusColor() }]}>
              {getStatusText()}
            </Text>
          </View>
        </View>
        <SimplePressable
          onPress={async () => {
            await Promise.all([refresh(), refreshRoutePacks(), refreshSyncMeta()]);
          }}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons
            name="refresh"
            size={20}
            color={theme.colors.textSecondary}
          />
        </SimplePressable>
      </View>

      {/* Progress bar during download */}
      {isDownloading || downloadState === "inactive" ? (
        <ProgressBar
          progress={progress}
          color={theme.colors.primary}
          backgroundColor={theme.colors.border}
        />
      ) : null}

      {/* Info section */}
      <View style={styles.infoSection}>
        <View style={styles.infoItem}>
          <Ionicons
            name="cellular"
            size={16}
            color={theme.colors.textSecondary}
          />
          <Text
            style={[styles.infoText, { color: theme.colors.textSecondary }]}
          >
            {estimatedSizeMB} MB estimated
          </Text>
        </View>
        <View style={styles.infoItem}>
          <Ionicons
            name="location"
            size={16}
            color={theme.colors.textSecondary}
          />
          <Text
            style={[styles.infoText, { color: theme.colors.textSecondary }]}
          >
            BSU Campus Area
          </Text>
        </View>
      </View>

      {/* Action buttons */}
      <View style={styles.actions}>
        {!isDownloaded && !isDownloading && downloadState !== "inactive" && (
          <SimplePressable
            style={[
              styles.primaryButton,
              { backgroundColor: theme.colors.primary },
            ]}
            onPress={handleDownload}
          >
            <Ionicons
              name="cloud-download"
              size={18}
              color={theme.colors.textInverse}
            />
            <Text
              style={[
                styles.primaryButtonText,
                { color: theme.colors.textInverse },
              ]}
            >
              Download
            </Text>
          </SimplePressable>
        )}

        {isDownloading ? (
          <SimplePressable
            style={[
              styles.secondaryButton,
              { borderColor: theme.colors.border },
            ]}
            onPress={handlePauseResume}
          >
            <Ionicons name="pause" size={18} color={theme.colors.text} />
            <Text
              style={[styles.secondaryButtonText, { color: theme.colors.text }]}
            >
              Pause
            </Text>
          </SimplePressable>
        ) : null}

        {downloadState === "inactive" && !isDownloading && (
          <SimplePressable
            style={[
              styles.primaryButton,
              { backgroundColor: theme.colors.primary },
            ]}
            onPress={handlePauseResume}
          >
            <Ionicons name="play" size={18} color={theme.colors.textInverse} />
            <Text
              style={[
                styles.primaryButtonText,
                { color: theme.colors.textInverse },
              ]}
            >
              Resume
            </Text>
          </SimplePressable>
        )}

        {isDownloaded ? (
          <SimplePressable
            style={[styles.deleteButton, { borderColor: theme.colors.error }]}
            onPress={handleDelete}
            disabled={isDeleting}
          >
            {isDeleting ? (
              <ActivityIndicator size="small" color={theme.colors.error} />
            ) : (
              <>
                <Ionicons name="trash" size={18} color={theme.colors.error} />
                <Text
                  style={[
                    styles.deleteButtonText,
                    { color: theme.colors.error },
                  ]}
                >
                  Delete
                </Text>
              </>
            )}
          </SimplePressable>
        ) : null}
      </View>

      {/* Help text */}
      <Text style={[styles.helpText, { color: theme.colors.textTertiary }]}>
        Download the campus map for offline use. Works without internet
        connection.
      </Text>

      <View
        style={[
          styles.summaryCard,
          {
            borderColor: theme.colors.border,
            backgroundColor: theme.colors.background,
          },
        ]}
      >
        <View style={styles.summaryHeader}>
          <Ionicons name="analytics" size={16} color={theme.colors.primary} />
          <Text style={[styles.summaryTitle, { color: theme.colors.text }]}>
            Downloaded Packs Summary
          </Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={[styles.summaryLabel, { color: theme.colors.textSecondary }]}>
            Total saved data
          </Text>
          <Text style={[styles.summaryValue, { color: theme.colors.text }]}>
            {totalDownloadedMB.toFixed(1)} MB
          </Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={[styles.summaryLabel, { color: theme.colors.textSecondary }]}>
            Packs downloaded
          </Text>
          <Text style={[styles.summaryValue, { color: theme.colors.text }]}>
            {downloadedPacksCount}
          </Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={[styles.summaryLabel, { color: theme.colors.textSecondary }]}>
            Last synced
          </Text>
          <Text style={[styles.summaryValue, { color: theme.colors.text }]}>
            {lastSyncText}
          </Text>
        </View>
      </View>

      <View
        style={[
          styles.routePackSection,
          { borderTopColor: theme.colors.border },
        ]}
      >
        <View style={styles.routePackHeader}>
          <Text style={[styles.routePackTitle, { color: theme.colors.text }]}>
            Offline Route Packs
          </Text>
          {selectedStatus?.isDownloading ? (
            <Text
              style={[styles.routePackStatus, { color: theme.colors.primary }]}
            >
              Downloading {Math.round(selectedStatus.progress)}%
            </Text>
          ) : (
            <Text
              style={[
                styles.routePackStatus,
                {
                  color: selectedStatus?.isDownloaded
                    ? theme.colors.success
                    : theme.colors.textSecondary,
                },
              ]}
            >
              {selectedStatus?.isDownloaded ? "Ready Offline" : "Not Downloaded"}
            </Text>
          )}
        </View>

        <View style={styles.zoneChips}>
          {zones.map((zone) => {
            const active = zone.id === selectedZone?.id;
            const zoneStatus = statuses[zone.id];
            return (
              <SimplePressable
                key={zone.id}
                style={[
                  styles.zoneChip,
                  {
                    borderColor: active
                      ? theme.colors.primary
                      : theme.colors.border,
                    backgroundColor: active
                      ? `${theme.colors.primary}1A`
                      : theme.colors.surface,
                  },
                ]}
                onPress={() => setSelectedZoneId(zone.id)}
              >
                <Text
                  style={[
                    styles.zoneChipText,
                    {
                      color: active ? theme.colors.primary : theme.colors.text,
                    },
                  ]}
                >
                  {zone.name}
                </Text>
                {zoneStatus?.isDownloaded ? (
                  <Ionicons
                    name="checkmark-circle"
                    size={14}
                    color={theme.colors.success}
                  />
                ) : null}
              </SimplePressable>
            );
          })}
        </View>

        <View style={styles.routePackInfoRow}>
          <Text style={[styles.routePackInfoText, { color: theme.colors.textSecondary }]}>
            {Math.round(selectedEstimate.sizeMB)} MB est.
          </Text>
          <Text style={[styles.routePackInfoText, { color: theme.colors.textSecondary }]}>
            Includes favorites and menus
          </Text>
        </View>

        <View style={styles.actions}>
          {!selectedStatus?.isDownloaded && !selectedStatus?.isDownloading ? (
            <SimplePressable
              style={[
                styles.primaryButton,
                { backgroundColor: theme.colors.primary },
              ]}
              onPress={handleDownloadRoutePack}
            >
              <Ionicons
                name="download"
                size={18}
                color={theme.colors.textInverse}
              />
              <Text
                style={[
                  styles.primaryButtonText,
                  { color: theme.colors.textInverse },
                ]}
              >
                Download Zone
              </Text>
            </SimplePressable>
          ) : null}

          {selectedStatus?.isDownloaded ? (
            <SimplePressable
              style={[styles.deleteButton, { borderColor: theme.colors.error }]}
              onPress={handleDeleteRoutePack}
              disabled={isDeletingRoutePack}
            >
              {isDeletingRoutePack ? (
                <ActivityIndicator size="small" color={theme.colors.error} />
              ) : (
                <>
                  <Ionicons name="trash" size={18} color={theme.colors.error} />
                  <Text
                    style={[
                      styles.deleteButtonText,
                      { color: theme.colors.error },
                    ]}
                  >
                    Delete Zone
                  </Text>
                </>
              )}
            </SimplePressable>
          ) : null}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  compactContainer: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
  },
  compactText: {
    flex: 1,
    fontSize: 14,
    fontWeight: "500",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  headerText: {
    gap: 2,
  },
  title: {
    fontSize: 16,
    fontWeight: "600",
  },
  subtitle: {
    fontSize: 13,
  },
  progressBar: {
    height: 6,
    borderRadius: 3,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 3,
  },
  infoSection: {
    flexDirection: "row",
    gap: 16,
  },
  infoItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  infoText: {
    fontSize: 12,
  },
  actions: {
    flexDirection: "row",
    gap: 8,
  },
  primaryButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 10,
    gap: 6,
    flex: 1,
  },
  primaryButtonText: {
    color: "transparent",
    fontSize: 14,
    fontWeight: "600",
  },
  secondaryButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1.5,
    gap: 6,
    flex: 1,
  },
  secondaryButtonText: {
    fontSize: 14,
    fontWeight: "600",
  },
  deleteButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1.5,
    gap: 6,
    flex: 1,
  },
  deleteButtonText: {
    fontSize: 14,
    fontWeight: "600",
  },
  helpText: {
    fontSize: 12,
    lineHeight: 16,
  },
  routePackSection: {
    marginTop: 4,
    paddingTop: 14,
    borderTopWidth: 1,
    gap: 10,
  },
  routePackHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  routePackTitle: {
    fontSize: 15,
    fontWeight: "600",
  },
  routePackStatus: {
    fontSize: 12,
    fontWeight: "500",
  },
  zoneChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  zoneChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 7,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  zoneChipText: {
    fontSize: 12,
    fontWeight: "500",
  },
  routePackInfoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  routePackInfoText: {
    fontSize: 12,
  },
  summaryCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  summaryHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  summaryTitle: {
    fontSize: 13,
    fontWeight: "600",
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  summaryLabel: {
    fontSize: 12,
  },
  summaryValue: {
    fontSize: 12,
    fontWeight: "600",
  },
});

export default OfflineMapSettings;
