import { isOnline, subscribeToNetworkChanges } from "@/services/networkDetector";
import { subscribeSyncStatus } from "@/services/networkSyncManager";
import {
  type RealtimeDomain,
  useDomainRealtimeHealth,
} from "@/stores/realtimeDomainStore";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

type DomainSyncStatusProps = {
  domain: RealtimeDomain;
};

export default function DomainSyncStatus({ domain }: DomainSyncStatusProps) {
  const { theme } = useTheme();
  const health = useDomainRealtimeHealth(domain);
  const [online, setOnline] = useState(isOnline());
  const [pendingQueueCount, setPendingQueueCount] = useState(0);

  useEffect(() => {
    const unsubscribeNetwork = subscribeToNetworkChanges((status) => {
      setOnline(status === "online");
    });
    const unsubscribeSync = subscribeSyncStatus((status) => {
      setPendingQueueCount(status.pendingCount);
    });

    return () => {
      unsubscribeNetwork();
      unsubscribeSync();
    };
  }, []);

  const status = useMemo(() => {
    if (!online) {
      return {
        text: `Offline queue: ${pendingQueueCount}`,
        icon: "cloud-offline-outline" as const,
        color: theme.colors.warning,
        bg: `${theme.colors.warning}1A`,
      };
    }

    if (pendingQueueCount > 0) {
      return {
        text: `Offline queue: ${pendingQueueCount}`,
        icon: "sync-outline" as const,
        color: theme.colors.warning,
        bg: `${theme.colors.warning}1A`,
      };
    }

    if (health === "reconnecting") {
      return {
        text: "Reconnecting",
        icon: "radio-outline" as const,
        color: theme.colors.info || theme.colors.primary,
        bg: `${theme.colors.info || theme.colors.primary}1A`,
      };
    }

    return {
      text: "Live",
      icon: "checkmark-circle-outline" as const,
      color: theme.colors.success,
      bg: `${theme.colors.success}1A`,
    };
  }, [health, online, pendingQueueCount, theme.colors]);

  return (
    <View style={[styles.badge, { backgroundColor: status.bg }]}>
      <Ionicons name={status.icon} size={12} color={status.color} />
      <Text style={[styles.label, { color: status.color }]}>{status.text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  label: {
    fontSize: 11,
    fontWeight: "700",
  },
});

