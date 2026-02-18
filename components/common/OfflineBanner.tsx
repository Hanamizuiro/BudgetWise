import { useThemeCompat as useTheme } from "@/stores/themeStore";
import {
    isOnline,
    subscribeToNetworkChanges,
} from "@/services/networkDetector";
import { getPendingOperationsCount, subscribeSyncStatus } from "@/services/networkSyncManager";
import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import {
    ActivityIndicator,
    Animated,
    StyleSheet,
    Text,
        View,
} from "react-native";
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
  const [isOffline, setIsOffline] = useState(!isOnline());
  const [isDismissed, setIsDismissed] = useState(false);
  const [slideAnim] = useState(new Animated.Value(-60));
  const [pendingCount, setPendingCount] = useState(0);
  const [conflictCount, setConflictCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);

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
      toValue: shouldShow ? 0 : -60,
      duration: 300,
      useNativeDriver: true,
    }).start();
  }, [isOffline, conflictCount, isDismissed, slideAnim]);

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
        <Text style={styles.text}>{getMessage()}</Text>
      </View>
      {dismissible && !isSyncing && (
        <SimplePressable
          onPress={() => setIsDismissed(true)}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          style={styles.dismissButton}
        >
          <Ionicons name="close" size={18} color="#FFFFFF" />
        </SimplePressable>
      )}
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
    paddingVertical: 10,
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

