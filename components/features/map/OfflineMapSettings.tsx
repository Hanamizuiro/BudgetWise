/**
 * Offline Map Settings Component
 *
 * UI for downloading, managing, and displaying offline map pack status.
 * Shows download progress, storage info, and delete options.
 */

import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { useOfflineMaps } from "@/hooks/useOfflineMaps";
import { haptics } from "@/utils/haptics";
import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
    View,
} from "react-native";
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

  // Handle download button press
  const handleDownload = useCallback(async () => {
    haptics.light();
    await downloadBSU();
  }, [downloadBSU]);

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
            setIsDeleting(false);
          },
        },
      ],
    );
  }, [deleteBSU]);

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
          onPress={refresh}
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
            <Ionicons name="cloud-download" size={18} color="#fff" />
            <Text style={styles.primaryButtonText}>Download</Text>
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
            <Ionicons name="play" size={18} color="#fff" />
            <Text style={styles.primaryButtonText}>Resume</Text>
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
    color: "#fff",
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
});

export default OfflineMapSettings;

