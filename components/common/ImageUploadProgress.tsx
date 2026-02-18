/**
 * ImageUploadProgress Component
 * 
 * Shows upload progress for images like WhatsApp/Instagram.
 * Features:
 * - Circular progress indicator
 * - Thumbnail preview
 * - Cancel button
 * - Error state with retry
 */

import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { getImagePolicy } from "@/utils/imagePolicy";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import React from "react";
import {
    ActivityIndicator,
    StyleSheet,
    Text,
        View,
} from "react-native";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withTiming,
} from "react-native-reanimated";

export type UploadStatus = "pending" | "uploading" | "success" | "error";

interface ImageUploadProgressProps {
  /** URI of the image being uploaded */
  imageUri: string;
  /** Upload progress (0-100) */
  progress: number;
  /** Current upload status */
  status: UploadStatus;
  /** Error message if status is 'error' */
  errorMessage?: string;
  /** Called when cancel button is pressed */
  onCancel?: () => void;
  /** Called when retry button is pressed */
  onRetry?: () => void;
  /** Size of the thumbnail */
  size?: number;
}

export default function ImageUploadProgress({
  imageUri,
  progress,
  status,
  errorMessage,
  onCancel,
  onRetry,
  size = 80,
}: ImageUploadProgressProps) {
  const { theme } = useTheme();
  const imagePolicy = getImagePolicy("uploadPreview");
  const progressValue = useSharedValue(0);

  // Update progress animation
  React.useEffect(() => {
    progressValue.value = withTiming(progress / 100, { duration: 200 });
  }, [progress, progressValue]);

  const progressStyle = useAnimatedStyle(() => ({
    width: `${progressValue.value * 100}%`,
  }));

  const renderOverlay = () => {
    switch (status) {
      case "pending":
        return (
          <View style={styles.overlay}>
            <Ionicons name="time-outline" size={24} color="#FFFFFF" />
            <Text style={styles.statusText}>Waiting...</Text>
          </View>
        );

      case "uploading":
        return (
          <View style={styles.overlay}>
            <ActivityIndicator size="small" color="#FFFFFF" />
            <Text style={styles.statusText}>{progress}%</Text>
            {onCancel && (
              <SimplePressable
                style={styles.cancelButton}
                onPress={onCancel}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="close-circle" size={20} color="#FFFFFF" />
              </SimplePressable>
            )}
          </View>
        );

      case "success":
        return (
          <View style={[styles.overlay, styles.successOverlay]}>
            <Ionicons name="checkmark-circle" size={32} color="#4CAF50" />
          </View>
        );

      case "error":
        return (
          <View style={[styles.overlay, styles.errorOverlay]}>
            <Ionicons name="alert-circle" size={24} color="#F44336" />
            <Text style={styles.errorText} numberOfLines={1}>
              {errorMessage || "Upload failed"}
            </Text>
            {onRetry && (
              <SimplePressable
                style={styles.retryButton}
                onPress={onRetry}
              >
                <Ionicons name="refresh" size={16} color="#FFFFFF" />
                <Text style={styles.retryText}>Retry</Text>
              </SimplePressable>
            )}
          </View>
        );

      default:
        return null;
    }
  };

  return (
    <View style={[styles.container, { width: size, height: size }]}>
      {/* Thumbnail */}
      <Image
        source={{ uri: imageUri }}
        style={[styles.thumbnail, { borderRadius: size * 0.1 }]}
        contentFit="cover"
        cachePolicy={imagePolicy.cachePolicy}
        transition={imagePolicy.transition}
        priority={imagePolicy.priority}
        allowDownscaling={imagePolicy.allowDownscaling}
      />

      {/* Progress bar (for uploading state) */}
      {status === "uploading" && (
        <View style={styles.progressBarContainer}>
          <Animated.View
            style={[
              styles.progressBar,
              { backgroundColor: theme.colors.primary },
              progressStyle,
            ]}
          />
        </View>
      )}

      {/* Status overlay */}
      {renderOverlay()}
    </View>
  );
}

/**
 * Batch upload progress component for multiple images
 */
interface BatchUploadProgressProps {
  uploads: Array<{
    id: string;
    imageUri: string;
    progress: number;
    status: UploadStatus;
    errorMessage?: string;
  }>;
  onCancel?: (id: string) => void;
  onRetry?: (id: string) => void;
  onRemove?: (id: string) => void;
}

export function BatchUploadProgress({
  uploads,
  onCancel,
  onRetry,
  onRemove,
}: BatchUploadProgressProps) {
  const { theme } = useTheme();

  if (uploads.length === 0) return null;

  const completedCount = uploads.filter((u) => u.status === "success").length;
  const totalCount = uploads.length;
  const overallProgress = Math.round(
    uploads.reduce((acc, u) => acc + u.progress, 0) / totalCount
  );

  return (
    <View style={[styles.batchContainer, { backgroundColor: theme.colors.surface }]}>
      {/* Summary header */}
      <View style={styles.batchHeader}>
        <Text style={[styles.batchTitle, { color: theme.colors.text }]}>
          Uploading Images ({completedCount}/{totalCount})
        </Text>
        <Text style={[styles.batchProgress, { color: theme.colors.textSecondary }]}>
          {overallProgress}%
        </Text>
      </View>

      {/* Overall progress bar */}
      <View style={[styles.batchProgressBar, { backgroundColor: theme.colors.border }]}>
        <View
          style={[
            styles.batchProgressFill,
            { width: `${overallProgress}%`, backgroundColor: theme.colors.primary },
          ]}
        />
      </View>

      {/* Individual upload thumbnails */}
      <View style={styles.batchThumbnails}>
        {uploads.map((upload) => (
          <ImageUploadProgress
            key={upload.id}
            imageUri={upload.imageUri}
            progress={upload.progress}
            status={upload.status}
            errorMessage={upload.errorMessage}
            onCancel={onCancel ? () => onCancel(upload.id) : undefined}
            onRetry={onRetry ? () => onRetry(upload.id) : undefined}
            size={60}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "relative",
    overflow: "hidden",
    borderRadius: 8,
  },
  thumbnail: {
    width: "100%",
    height: "100%",
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 4,
  },
  successOverlay: {
    backgroundColor: "rgba(255, 255, 255, 0.9)",
  },
  errorOverlay: {
    backgroundColor: "rgba(0, 0, 0, 0.7)",
  },
  statusText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "600",
    marginTop: 4,
  },
  errorText: {
    color: "#FFFFFF",
    fontSize: 10,
    marginTop: 2,
    textAlign: "center",
    paddingHorizontal: 4,
  },
  cancelButton: {
    position: "absolute",
    top: 4,
    right: 4,
  },
  retryButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F44336",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    marginTop: 4,
    gap: 4,
  },
  retryText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "500",
  },
  progressBarContainer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 4,
    backgroundColor: "rgba(0, 0, 0, 0.3)",
  },
  progressBar: {
    height: "100%",
  },
  // Batch upload styles
  batchContainer: {
    padding: 12,
    borderRadius: 12,
    marginVertical: 8,
  },
  batchHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  batchTitle: {
    fontSize: 14,
    fontWeight: "600",
  },
  batchProgress: {
    fontSize: 14,
    fontWeight: "500",
  },
  batchProgressBar: {
    height: 4,
    borderRadius: 2,
    marginBottom: 12,
    overflow: "hidden",
  },
  batchProgressFill: {
    height: "100%",
    borderRadius: 2,
  },
  batchThumbnails: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
});

