import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { isOnline, subscribeToNetworkChanges } from "@/services/networkDetector";
import {
  subscribeSyncStatus,
  SyncStatusSnapshot,
} from "@/services/networkSyncManager";
import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

interface FeatureSyncBadgeProps {
  label: string;
  trackedOperations?: string[];
}

const EMPTY_STATUS: SyncStatusSnapshot = {
  isSyncing: false,
  pendingCount: 0,
  conflictCount: 0,
  operationsByType: {},
};

export default function FeatureSyncBadge({
  label,
  trackedOperations = [],
}: FeatureSyncBadgeProps) {
  const { theme } = useTheme();
  const [online, setOnline] = useState(isOnline());
  const [status, setStatus] = useState<SyncStatusSnapshot>(EMPTY_STATUS);

  useEffect(() => {
    const unsubscribeNetwork = subscribeToNetworkChanges((nextStatus) => {
      setOnline(nextStatus === "online");
    });
    const unsubscribeSync = subscribeSyncStatus((nextStatus) => {
      setStatus(nextStatus);
    });

    return () => {
      unsubscribeNetwork();
      unsubscribeSync();
    };
  }, []);

  const featurePendingCount = useMemo(() => {
    if (trackedOperations.length === 0) {
      return status.pendingCount;
    }
    return trackedOperations.reduce((total, operation) => {
      return total + (status.operationsByType[operation] || 0);
    }, 0);
  }, [status.operationsByType, status.pendingCount, trackedOperations]);

  if (online && status.conflictCount === 0 && featurePendingCount === 0) {
    return null;
  }

  let icon: keyof typeof Ionicons.glyphMap = "cloud-offline";
  let text = `${label} offline`;
  let color = theme.colors.warning;
  let backgroundColor = `${theme.colors.warning}18`;

  if (status.conflictCount > 0) {
    icon = "alert-circle";
    text = `${status.conflictCount} conflict${status.conflictCount > 1 ? "s" : ""}`;
    color = theme.colors.error;
    backgroundColor = `${theme.colors.error}18`;
  } else if (online && featurePendingCount > 0) {
    icon = "sync";
    text = `${featurePendingCount} pending`;
    color = theme.colors.primary;
    backgroundColor = `${theme.colors.primary}18`;
  }

  return (
    <View style={[styles.badge, { backgroundColor }]}>
      <Ionicons name={icon} size={12} color={color} />
      <Text style={[styles.text, { color }]} numberOfLines={1}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  text: {
    fontSize: 11,
    fontWeight: "600",
  },
});
