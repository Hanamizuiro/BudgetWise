/**
 * Offline Indicator Component
 *
 * Shows network status and pending sync operations like Spotify/WhatsApp
 * Features:
 * - Offline banner with sync queue count
 * - Animated syncing indicator
 * - Auto-dismiss when back online
 * - Manual retry button for failed syncs
 * - Detailed sync queue breakdown
 */

import { useNetworkCompat as useNetwork, useSyncStatus } from "@/stores/networkStore";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { haptics } from "@/utils/haptics";
import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SimplePressable } from "@/components/ui/ThemedPressable";

interface OfflineIndicatorProps {
  /** Show at top or bottom of screen */
  position?: "top" | "bottom";
  /** Additional padding from edge */
  edgeOffset?: number;
  /** Callback when user taps to retry sync */
  onRetrySync?: () => Promise<void>;
  /** Show even when online but has pending sync */
  showPendingWhenOnline?: boolean;
  /** Show detailed sync queue breakdown */
  showDetails?: boolean;
}

export default function OfflineIndicator({
  position = "bottom",
  edgeOffset = 0,
  onRetrySync,
  showPendingWhenOnline = true,
  showDetails = false,
}: OfflineIndicatorProps) {
  const { theme } = useTheme();
  const { isOnline, refreshSyncStatus } = useNetwork();
  const { hasPending, count } = useSyncStatus();
  const [isRetrying, setIsRetrying] = useState(false);
  const [showExpanded, setShowExpanded] = useState(false);

  // Animation values
  const slideAnim = useRef(new Animated.Value(100)).current;
  const syncRotation = useRef(new Animated.Value(0)).current;

  // Show/hide animation
  useEffect(() => {
    const shouldShow = !isOnline || (showPendingWhenOnline && hasPending);

    Animated.spring(slideAnim, {
      toValue: shouldShow ? 0 : 100,
      useNativeDriver: true,
      tension: 100,
      friction: 10,
    }).start();
  }, [isOnline, hasPending, showPendingWhenOnline, slideAnim]);

  // Sync icon rotation animation
  useEffect(() => {
    if (isOnline && hasPending) {
      // Spin when syncing
      const spin = Animated.loop(
        Animated.timing(syncRotation, {
          toValue: 1,
          duration: 1500,
          useNativeDriver: true,
        }),
      );
      spin.start();
      return () => spin.stop();
    } else {
      syncRotation.setValue(0);
    }
  }, [isOnline, hasPending, syncRotation]);

  const spinInterpolate = syncRotation.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });

  // Determine content based on state
  const getContent = () => {
    if (!isOnline) {
      const warningColor = theme.colors.warning || "#F59E0B";
      return {
        icon: "cloud-offline" as const,
        text: count > 0 ? `Offline · ${count} pending` : "You're offline",
        subtext: count > 0 ? "Will sync when online" : "Check your connection",
        color: warningColor,
        bgColor: theme.colors.surface,
        borderColor: `${warningColor}50`,
        canRetry: false,
      };
    }

    if (hasPending) {
      const primaryColor = theme.colors.primary || "#16A34A";
      return {
        icon: "sync" as const,
        text: `Syncing ${count} item${count !== 1 ? "s" : ""}...`,
        subtext: "Uploading your changes",
        color: primaryColor,
        bgColor: theme.colors.surface,
        borderColor: `${primaryColor}50`,
        canRetry: true,
      };
    }

    return null;
  };

  // Handle retry tap
  const handleRetryTap = async () => {
    if (!onRetrySync || isRetrying) return;

    haptics.medium();
    setIsRetrying(true);

    try {
      await onRetrySync();
      await refreshSyncStatus();
    } finally {
      setIsRetrying(false);
    }
  };

  // Handle banner tap
  const handleBannerTap = () => {
    if (showDetails && count > 0) {
      haptics.light();
      setShowExpanded(!showExpanded);
    } else if (onRetrySync && isOnline) {
      handleRetryTap();
    }
  };

  const content = getContent();

  if (!content) {
    return null;
  }
  const isCompactOffline = !isOnline && count === 0;

  const positionStyle =
    position === "top" ? { top: edgeOffset } : { bottom: edgeOffset };

  return (
    <Animated.View
      style={[
        styles.container,
        positionStyle,
        { transform: [{ translateY: slideAnim }] },
      ]}
    >
      <SimplePressable
        style={[
          styles.banner,
          isCompactOffline ? styles.bannerCompact : styles.bannerExpanded,
          {
            backgroundColor: content.bgColor,
            borderColor: content.borderColor,
          },
        ]}
        onPress={handleBannerTap}
        accessibilityRole="alert"
        accessibilityLabel={content.text}
      >
        <Animated.View
          style={
            content.icon === "sync"
              ? { transform: [{ rotate: spinInterpolate }] }
              : undefined
          }
        >
          <Ionicons name={content.icon} size={18} color={content.color} />
        </Animated.View>

        <View
          style={[
            styles.textContainer,
            isCompactOffline ? styles.textContainerCompact : null,
          ]}
        >
          <Text
            style={[
              styles.text,
              isCompactOffline ? styles.textCompact : null,
              { color: content.color },
            ]}
          >
            {content.text}
          </Text>
          {showExpanded && content.subtext && !isCompactOffline && (
            <Text style={[styles.subtext, { color: content.color }]}>
              {content.subtext}
            </Text>
          )}
        </View>

        {!isOnline && count > 0 && (
          <View style={[styles.badge, { backgroundColor: content.color }]}>
            <Text style={styles.badgeText}>{count}</Text>
          </View>
        )}

        {/* Retry button when online with pending items */}
        {isOnline && content.canRetry && onRetrySync && (
          <SimplePressable
            style={[styles.retryButton, { borderColor: content.color }]}
            onPress={handleRetryTap}
            disabled={isRetrying}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            {isRetrying ? (
              <ActivityIndicator size="small" color={content.color} />
            ) : (
              <Ionicons name="refresh" size={16} color={content.color} />
            )}
          </SimplePressable>
        )}

        {/* Expand indicator when details enabled */}
        {showDetails && count > 0 && !isCompactOffline && (
          <Ionicons
            name={showExpanded ? "chevron-up" : "chevron-down"}
            size={16}
            color={content.color}
          />
        )}
      </SimplePressable>
    </Animated.View>
  );
}

/**
 * Compact version for inline use (e.g., in headers)
 */
export function OfflineChip() {
  const { theme } = useTheme();
  const { isOnline } = useNetwork();
  const { hasPending, count } = useSyncStatus();

  if (isOnline && !hasPending) {
    return null;
  }

  return (
    <View
      style={[
        styles.chip,
        {
          backgroundColor: !isOnline
            ? `${theme.colors.error}15`
            : `${theme.colors.primary}15`,
        },
      ]}
    >
      <Ionicons
        name={!isOnline ? "cloud-offline" : "sync"}
        size={12}
        color={!isOnline ? theme.colors.error : theme.colors.primary}
      />
      {count > 0 && (
        <Text
          style={[
            styles.chipText,
            {
              color: !isOnline ? theme.colors.error : theme.colors.primary,
            },
          ]}
        >
          {count}
        </Text>
      )}
    </View>
  );
}

/**
 * Submission queue status for forms
 */
export function SubmissionQueueStatus() {
  const { theme } = useTheme();
  const { isOnline } = useNetwork();
  const { hasPending, count } = useSyncStatus();

  if (!hasPending) {
    return null;
  }

  return (
    <View
      style={[
        styles.queueStatus,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
        },
      ]}
    >
      <Ionicons
        name={isOnline ? "cloud-upload" : "time"}
        size={16}
        color={isOnline ? theme.colors.primary : theme.colors.textSecondary}
      />
      <View style={styles.queueTextContainer}>
        <Text style={[styles.queueTitle, { color: theme.colors.text }]}>
          {isOnline ? "Uploading..." : "Queued for upload"}
        </Text>
        <Text
          style={[styles.queueSubtitle, { color: theme.colors.textSecondary }]}
        >
          {count} item{count !== 1 ? "s" : ""}{" "}
          {isOnline ? "syncing" : "pending"}
        </Text>
      </View>
      {isOnline && (
        <View style={styles.progressIndicator}>
          <View
            style={[
              styles.progressBar,
              { backgroundColor: theme.colors.primary },
            ]}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    left: 16,
    right: 16,
    alignItems: "center",
    zIndex: 1000,
  },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-start",
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 18,
    borderWidth: 1,
    gap: 8,
    maxWidth: "94%",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.12,
        shadowRadius: 12,
      },
      android: {
        elevation: 6,
      },
    }),
  },
  bannerCompact: {
    alignSelf: "center",
  },
  bannerExpanded: {
    width: "100%",
    borderRadius: 14,
  },
  textContainer: {
    flex: 1,
  },
  textContainerCompact: {
    flex: 0,
  },
  text: {
    fontSize: 13,
    fontWeight: "500",
  },
  textCompact: {
    fontSize: 14,
    fontWeight: "700",
  },
  subtext: {
    fontSize: 12,
    opacity: 0.8,
    marginTop: 2,
  },
  badge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  badgeText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "600",
  },
  retryButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  // Chip styles
  chip: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 12,
    gap: 4,
  },
  chipText: {
    fontSize: 11,
    fontWeight: "600",
  },
  // Queue status styles
  queueStatus: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 12,
    marginVertical: 8,
  },
  queueTextContainer: {
    flex: 1,
  },
  queueTitle: {
    fontSize: 14,
    fontWeight: "600",
  },
  queueSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  progressIndicator: {
    width: 40,
    height: 4,
    backgroundColor: "#E0E0E0",
    borderRadius: 2,
    overflow: "hidden",
  },
  progressBar: {
    width: "60%",
    height: "100%",
    borderRadius: 2,
  },
});

