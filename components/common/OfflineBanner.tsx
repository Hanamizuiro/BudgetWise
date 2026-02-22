import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { trackQualitySignal } from "@/services/qualityTelemetryService";
import {
    isOnline,
    subscribeToNetworkChanges,
} from "@/services/networkDetector";
import { getPendingOperationsCount, subscribeSyncStatus } from "@/services/networkSyncManager";
import { Ionicons } from "@expo/vector-icons";
import { usePathname } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SimplePressable } from "@/components/ui/ThemedPressable";

interface OfflineBannerProps {
  /** Whether to show a dismiss button */
  dismissible?: boolean;
  /** Whether to show sync status */
  showSyncStatus?: boolean;
}

export default function OfflineBanner({
  dismissible = true,
  showSyncStatus = true,
}: OfflineBannerProps) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const [isOffline, setIsOffline] = useState(!isOnline());
  const [isDismissed, setIsDismissed] = useState(false);
  const [slideAnim] = useState(new Animated.Value(-120));
  const [pendingCount, setPendingCount] = useState(0);
  const [conflictCount, setConflictCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const [shownAt, setShownAt] = useState<number | null>(null);

  useEffect(() => {
    // Subscribe to network changes
    const unsubscribe = subscribeToNetworkChanges((status) => {
      const offline = status === "offline";
      setIsOffline(offline);

      // Reset dismissed state when coming back online then going offline again
      if (offline) {
        setIsDismissed(false);
      }
    });

    return () => {
      unsubscribe();
    };
  }, []);

  // Subscribe to sync status
  useEffect(() => {
    if (!showSyncStatus) return;

    const unsubscribe = subscribeSyncStatus((status) => {
      setIsSyncing(status.isSyncing);
      setPendingCount(status.pendingCount);
      setConflictCount(status.conflictCount);
    });

    // Initial check
    getPendingOperationsCount().then(setPendingCount);

    return () => {
      unsubscribe();
    };
  }, [showSyncStatus]);

  // Animate banner in/out
  useEffect(() => {
    const shouldShow = (isOffline || conflictCount > 0) && !isDismissed;
    Animated.timing(slideAnim, {
      toValue: shouldShow ? 0 : -120,
      duration: 300,
      useNativeDriver: true,
    }).start();
  }, [isOffline, conflictCount, isDismissed, slideAnim]);

  useEffect(() => {
    const shouldShow = (isOffline || conflictCount > 0) && !isDismissed;
    if (shouldShow && shownAt === null) {
      setShownAt(Date.now());
      return;
    }
    if (!shouldShow && shownAt !== null) {
      setShownAt(null);
    }
  }, [conflictCount, isDismissed, isOffline, shownAt]);

  useEffect(() => {
    if (conflictCount > 0) {
      setIsDismissed(false);
    }
  }, [conflictCount]);

  // Don't render anything if not needed.
  if (!(isOffline || conflictCount > 0) || isDismissed) {
    return null;
  }

  // Generate message based on sync status
  const getMessage = () => {
    if (conflictCount > 0) {
      return `${conflictCount} sync conflict${conflictCount > 1 ? "s" : ""} need review.`;
    }
    if (isSyncing) {
      return "Syncing changes...";
    }
    if (pendingCount > 0) {
      return `You're offline. ${pendingCount} change${pendingCount > 1 ? 's' : ''} pending.`;
    }
    return "You're offline. Showing cached data.";
  };

  const canDismiss = dismissible && !isSyncing;

  const handleDismiss = () => {
    if (shownAt && Date.now() - shownAt <= 2_000) {
      void trackQualitySignal({
        type: "offline_banner_collision",
        metadata: {
          screen: pathname,
          pendingCount,
          conflictCount,
          dismissedAfterMs: Date.now() - shownAt,
        },
        dedupeKey: `${pathname}:quick-dismiss`,
        throttleMs: 90_000,
      });
    }
    setIsDismissed(true);
  };

  return (
    <Animated.View
      style={[
        styles.container,
        {
          backgroundColor:
            conflictCount > 0
              ? theme.colors.error || "#DC2626"
              : isSyncing
                ? theme.colors.info || "#3B82F6"
                : theme.colors.warning || "#F59E0B",
          paddingTop: Math.max(insets.top + 6, 10),
          paddingBottom: 10,
          transform: [{ translateY: slideAnim }],
        },
      ]}
    >
      <View style={styles.content}>
        {conflictCount > 0 ? (
          <Ionicons name="alert-circle" size={18} color="#FFFFFF" />
        ) : isSyncing ? (
          <ActivityIndicator size="small" color="#FFFFFF" />
        ) : (
          <Ionicons 
            name={pendingCount > 0 ? "cloud-upload-outline" : "cloud-offline"} 
            size={18} 
            color="#FFFFFF" 
          />
        )}
        <Text style={styles.text} numberOfLines={2}>
          {getMessage()}
        </Text>
      </View>
      {canDismiss ? (
        <SimplePressable
          onPress={handleDismiss}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          style={styles.dismissButton}
        >
          <Ionicons name="close" size={18} color="#FFFFFF" />
        </SimplePressable>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 9999,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
  },
  content: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  text: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "500",
  },
  dismissButton: {
    padding: 4,
  },
});

