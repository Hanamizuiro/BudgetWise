/**
 * Dashboard Tab Screen
 * Shows owner dashboard if user owns restaurants, otherwise shows prompt to submit
 */

import OwnerDashboardScreen from "@/app/(owner)/dashboard";
import { ThemedText } from "@/components/ui/ThemedComponents";
import { useAuth } from "@/contexts/AuthContext";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import { getOwnedRestaurants } from "@/services/restaurantService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { logger } from "@/utils/logger";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
    ActivityIndicator,
    StyleSheet,
        View,
} from "react-native";
import { SimplePressable } from "@/components/ui/ThemedPressable";

export default function DashboardTabScreen() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);
  const [hasOwnedSpots, setHasOwnedSpots] = useState(false);

  const checkOwnership = useCallback(async (forceRefresh = false) => {
    if (!user) {
      setIsLoading(false);
      return;
    }
    try {
      const ownedRestaurants = await getOwnedRestaurants(true, true, {
        forceRefresh,
      });
      setHasOwnedSpots(ownedRestaurants && ownedRestaurants.length > 0);
    } catch (error) {
      logger.error("[Dashboard] Failed to check restaurant ownership:", error);
      setHasOwnedSpots(false);
    }
    setIsLoading(false);
  }, [user]);

  useEffect(() => {
    checkOwnership();
  }, [checkOwnership]);

  useRealtimeRefresh({
    tables: ["dining_spots", "restaurant_collaborators"],
    enabled: !!user,
    onRefresh: () => checkOwnership(true),
  });

  if (isLoading) {
    return (
      <View
        style={[styles.container, { backgroundColor: theme.colors.background }]}
      >
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  // If user owns restaurants, render the owner dashboard inline
  if (hasOwnedSpots) {
    return <OwnerDashboardScreen />;
  }

  // Otherwise show prompt to submit a spot
  return (
    <View
      style={[styles.container, { backgroundColor: theme.colors.background }]}
    >
      <View style={[styles.card, { backgroundColor: theme.colors.surface }]}>
        <View
          style={[
            styles.iconCircle,
            { backgroundColor: theme.colors.primary + "15" },
          ]}
        >
          <Ionicons
            name="storefront-outline"
            size={48}
            color={theme.colors.primary}
          />
        </View>
        <ThemedText variant="h3" weight="bold" style={styles.title}>
          No Stores Yet
        </ThemedText>
        <ThemedText variant="body" color="secondary" style={styles.description}>
          You don&apos;t have any assigned stores. Submit your stalls to get
          started!
        </ThemedText>
        <SimplePressable
          style={[styles.button, { backgroundColor: theme.colors.primary }]}
          onPress={() => router.push("/submit-spot")}
        >
          <Ionicons
            name="add-circle-outline"
            size={20}
            color={theme.colors.textInverse}
          />
          <ThemedText
            variant="body"
            weight="semiBold"
            style={styles.buttonText}
          >
            Submit Your Stall
          </ThemedText>
        </SimplePressable>
      </View>
    </View>
  );
}

const createStyles = (theme: { colors: Record<string, string> }) =>
  StyleSheet.create({
    container: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      paddingHorizontal: 24,
      paddingVertical: 40,
    },
    card: {
      padding: 40,
      borderRadius: 24,
      alignItems: "center",
      maxWidth: 340,
      width: "100%",
      shadowColor: theme.colors.shadow,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.08,
      shadowRadius: 16,
      elevation: 6,
    },
    iconCircle: {
      width: 100,
      height: 100,
      borderRadius: 50,
      justifyContent: "center",
      alignItems: "center",
      marginBottom: 28,
    },
    title: {
      textAlign: "center",
      marginBottom: 12,
      fontSize: 20,
    },
    description: {
      textAlign: "center",
      marginBottom: 32,
      lineHeight: 24,
      paddingHorizontal: 8,
    },
    button: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 16,
      paddingHorizontal: 28,
      borderRadius: 14,
      gap: 10,
      shadowColor: theme.colors.shadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.15,
      shadowRadius: 4,
      elevation: 3,
    },
    buttonText: {
      color: theme.colors.textInverse,
    },
  });

