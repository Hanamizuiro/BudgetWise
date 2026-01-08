import { useTheme } from "@/contexts/ThemeContext";
import {
  isOnline,
  subscribeToNetworkChanges,
} from "@/services/networkDetector";
import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import {
  Animated,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

interface OfflineBannerProps {
  /** Whether to show a dismiss button */
  dismissible?: boolean;
}

export default function OfflineBanner({
  dismissible = true,
}: OfflineBannerProps) {
  const { theme } = useTheme();
  const [isOffline, setIsOffline] = useState(!isOnline());
  const [isDismissed, setIsDismissed] = useState(false);
  const [slideAnim] = useState(new Animated.Value(-60));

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

  // Animate banner in/out
  useEffect(() => {
    const shouldShow = isOffline && !isDismissed;
    Animated.timing(slideAnim, {
      toValue: shouldShow ? 0 : -60,
      duration: 300,
      useNativeDriver: true,
    }).start();
  }, [isOffline, isDismissed, slideAnim]);

  // Don't render anything if online or dismissed
  if (!isOffline && !isDismissed) {
    return null;
  }

  return (
    <Animated.View
      style={[
        styles.container,
        {
          backgroundColor: theme.colors.warning || "#F59E0B",
          transform: [{ translateY: slideAnim }],
        },
      ]}
    >
      <View style={styles.content}>
        <Ionicons name="cloud-offline" size={18} color="#FFFFFF" />
        <Text style={styles.text}>You're offline. Showing cached data.</Text>
      </View>
      {dismissible && (
        <TouchableOpacity
          onPress={() => setIsDismissed(true)}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          style={styles.dismissButton}
        >
          <Ionicons name="close" size={18} color="#FFFFFF" />
        </TouchableOpacity>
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
