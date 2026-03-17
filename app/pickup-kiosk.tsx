import MenuTab from "@/components/features/restaurant/tabs/MenuTab";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import { getDiningSpotById } from "@/services/restaurantService";
import { type RealtimePayload } from "@/services/realtimeSync";
import { supabase } from "@/services/supabase";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function PickupKioskScreen() {
  const { theme } = useTheme();
  const colors = theme.colors;
  const router = useRouter();
  const params = useLocalSearchParams<{ spotId?: string; spotName?: string }>();

  const spotId = typeof params.spotId === "string" ? params.spotId : "";
  const spotName =
    typeof params.spotName === "string" ? params.spotName : "Pikcup Hub";
  const [isOwnerAssigned, setIsOwnerAssigned] = useState<boolean | null>(null);
  const isMountedRef = useRef(true);
  const kioskPalette = {
    canvas: theme.isDark ? "#0F1115" : colors.background,
    card: theme.isDark ? "#121723" : colors.surface,
    cardBorder: theme.isDark ? "rgba(148,163,184,0.18)" : colors.border,
    subtle: theme.isDark ? "#161D2A" : colors.primary + "10",
    subtleText: theme.isDark ? colors.textSecondary : colors.primary,
    activeStepBg: theme.isDark ? colors.primary + "18" : colors.primary + "12",
  };

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const [isPickupDisabledByOwner, setIsPickupDisabledByOwner] = useState(false);

  const checkOwnerAssignment = useCallback(async (bypassCache: boolean = false) => {
    if (!spotId) {
      if (isMountedRef.current) {
        setIsOwnerAssigned(false);
        setIsPickupDisabledByOwner(false);
      }
      return;
    }

    const spot = await getDiningSpotById(spotId, { bypassCache });
    if (!isMountedRef.current) return;

    if (spot && "pickup_orders_enabled" in spot && spot.pickup_orders_enabled === false) {
      setIsPickupDisabledByOwner(true);
    } else {
      setIsPickupDisabledByOwner(false);
    }

    let ownerId =
      typeof spot?.owner_id === "string" ? spot.owner_id.trim() : "";

    // Some payloads are missing owner_id; verify from dining_spots before gating pickup.
    if (!ownerId) {
      const { data: ownerRow, error } = await supabase
        .from("dining_spots")
        .select("owner_id, pickup_orders_enabled")
        .eq("id", spotId)
        .maybeSingle();
      if (!error) {
        ownerId =
          ownerRow && typeof ownerRow.owner_id === "string"
            ? ownerRow.owner_id.trim()
            : "";
        
        if (ownerRow && ownerRow.pickup_orders_enabled === false) {
          if (isMountedRef.current) setIsPickupDisabledByOwner(true);
        }
      }
    }

    if (isMountedRef.current) {
      setIsOwnerAssigned(ownerId.length > 0);
    }
  }, [spotId]);

  useEffect(() => {
    void checkOwnerAssignment();
  }, [checkOwnerAssignment]);

  const shouldRefreshOwnerAssignment = useCallback(
    (payload: RealtimePayload) => {
      if (!spotId || payload.table !== "dining_spots") return false;
      const row = (payload.new || payload.old) as { id?: string | null } | null;
      return row?.id === spotId;
    },
    [spotId],
  );

  useRealtimeRefresh({
    tables: [],
    enabled: !!spotId,
    debounceMs: 220,
    subscriptions: spotId
      ? [{ table: "dining_spots", filter: `id=eq.${spotId}` }]
      : [],
    shouldRefresh: shouldRefreshOwnerAssignment,
    onRefresh: () => {
      void checkOwnerAssignment(true);
    },
  });

  if (!spotId) {
    return (
      <SafeAreaView
        style={[styles.container, { backgroundColor: colors.background }]}
      >
        <View style={styles.header}>
          <SimplePressable onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={24} color={colors.text} />
          </SimplePressable>
          <Text style={[styles.headerTitle, { color: colors.text }]}>
            Pikcup Hub
          </Text>
          <View style={{ width: 24 }} />
        </View>
        <View style={styles.emptyWrap}>
          <Text style={[styles.emptyTitle, { color: colors.text }]}>
            Restaurant not found
          </Text>
          <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
            Open a restaurant first, then tap Pickup again.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (isOwnerAssigned === null) {
    return (
      <SafeAreaView
        style={[styles.container, { backgroundColor: colors.background }]}
      >
        <View style={styles.header}>
          <SimplePressable onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={24} color={colors.text} />
          </SimplePressable>
          <Text style={[styles.headerTitle, { color: colors.text }]}>
            Pikcup Hub
          </Text>
          <View style={{ width: 24 }} />
        </View>
        <View style={styles.emptyWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
            Checking stall pickup availability...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (isPickupDisabledByOwner) {
    return (
      <SafeAreaView
        style={[styles.container, { backgroundColor: colors.background }]}
      >
        <View style={styles.header}>
          <SimplePressable onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={24} color={colors.text} />
          </SimplePressable>
          <Text style={[styles.headerTitle, { color: colors.text }]}>
            Pikcup Hub
          </Text>
          <View style={{ width: 24 }} />
        </View>
        <View style={styles.emptyWrap}>
          <Text style={[styles.emptyTitle, { color: colors.text }]}>
            Pickup unavailable
          </Text>
          <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
            The owner of {spotName || "this stall"} has temporarily disabled new pickup orders. Please try again later.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!isOwnerAssigned) {
    return (
      <SafeAreaView
        style={[styles.container, { backgroundColor: colors.background }]}
      >
        <View style={styles.header}>
          <SimplePressable onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={24} color={colors.text} />
          </SimplePressable>
          <Text style={[styles.headerTitle, { color: colors.text }]}>
            Pikcup Hub
          </Text>
          <View style={{ width: 24 }} />
        </View>
        <View style={styles.emptyWrap}>
          <Text style={[styles.emptyTitle, { color: colors.text }]}>
            Pickup unavailable
          </Text>
          <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
            This stall has no assigned owner yet, so pickup ordering is
            disabled.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  const pickupIntro = (
    <View
      style={[
        styles.kioskIntroCard,
        {
          backgroundColor: kioskPalette.card,
          borderColor: kioskPalette.cardBorder,
        },
      ]}
    >
      <View style={styles.kioskIntroTop}>
        <Ionicons name="fast-food-outline" size={18} color={colors.primary} />
        <Text style={[styles.kioskIntroTitle, { color: colors.text }]}>
          Self-Service Pickup
        </Text>
      </View>

      <Text
        numberOfLines={1}
        style={[styles.kioskIntroSubtitle, { color: colors.textSecondary }]}
      >
        Build your order, then confirm pickup.
      </Text>

      <View style={styles.stepRow}>
        <View
          style={[
            styles.stepPill,
            {
              backgroundColor: kioskPalette.activeStepBg,
              borderColor: colors.primary + "44",
            },
          ]}
        >
          <Text style={[styles.stepText, { color: colors.primary }]}>
            1. Select
          </Text>
        </View>
        <Ionicons
          name="chevron-forward"
          size={14}
          color={colors.textSecondary}
        />
        <View
          style={[
            styles.stepPill,
            {
              backgroundColor: kioskPalette.subtle,
              borderColor: kioskPalette.cardBorder,
            },
          ]}
        >
          <Text style={[styles.stepText, { color: kioskPalette.subtleText }]}>
            2. Review
          </Text>
        </View>
        <Ionicons
          name="chevron-forward"
          size={14}
          color={colors.textSecondary}
        />
        <View
          style={[
            styles.stepPill,
            {
              backgroundColor: kioskPalette.subtle,
              borderColor: kioskPalette.cardBorder,
            },
          ]}
        >
          <Text style={[styles.stepText, { color: kioskPalette.subtleText }]}>
            3. Place
          </Text>
        </View>
      </View>
    </View>
  );

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: kioskPalette.canvas }]}
    >
      <View
        style={[styles.header, { borderBottomColor: kioskPalette.cardBorder }]}
      >
        <SimplePressable onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </SimplePressable>
        <Text
          style={[styles.headerTitle, { color: colors.text }]}
          numberOfLines={1}
        >
          {spotName}
        </Text>
        <View style={{ width: 24 }} />
      </View>

      <MenuTab
        restaurantId={spotId}
        useBottomSheet={false}
        scrollEnabled
        showPickupActions
        headerContent={pickupIntro}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: 18,
    fontWeight: "800",
    marginHorizontal: 12,
  },
  kioskIntroCard: {
    marginHorizontal: 16,
    marginTop: 10,
    marginBottom: 8,
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 15,
    gap: 10,
  },
  kioskIntroTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  kioskIntroTitle: {
    fontSize: 16,
    fontWeight: "800",
  },
  kioskIntroSubtitle: {
    fontSize: 13.5,
    lineHeight: 21,
  },
  stepRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
    flexWrap: "nowrap",
  },
  stepPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  stepText: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.2,
  },
  emptyWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: "700",
  },
  emptySubtitle: {
    fontSize: 14,
    textAlign: "center",
  },
});
