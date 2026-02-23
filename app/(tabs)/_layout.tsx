import { useAuth } from "@/contexts/AuthContext";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import { getPendingPickupOrdersCountForDiningSpots } from "@/services/ownerPickupService";
import { getMyActivePickupOrdersCount } from "@/services/pickupOrderService";
import { getOwnedRestaurants } from "@/services/restaurantService";
import { useIsNavigating } from "@/stores";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import { Tabs, useFocusEffect } from "expo-router";
import React, { useCallback, useMemo, useRef, useState } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const OWNERSHIP_REFRESH_TTL_MS = 15 * 1000;

export default function TabLayout() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const isNavigating = useIsNavigating();
  const [hasOwnedStores, setHasOwnedStores] = useState(false);
  const [activePickupCount, setActivePickupCount] = useState(0);
  const [pendingPickupCount, setPendingPickupCount] = useState(0);
  const [ownedSpotIds, setOwnedSpotIds] = useState<string[]>([]);
  const lastOwnershipRefreshAtRef = useRef(0);
  const isOwnershipRefreshInProgressRef = useRef(false);
  const hasPendingOwnershipRefreshRef = useRef(false);

  const checkOwnership = useCallback(async (force = false) => {
    if (!user) {
      setHasOwnedStores(false);
      setActivePickupCount(0);
      setPendingPickupCount(0);
      setOwnedSpotIds([]);
      lastOwnershipRefreshAtRef.current = Date.now();
      return;
    }

    const now = Date.now();
    if (
      !force &&
      now - lastOwnershipRefreshAtRef.current < OWNERSHIP_REFRESH_TTL_MS
    ) {
      return;
    }

    if (isOwnershipRefreshInProgressRef.current) {
      hasPendingOwnershipRefreshRef.current = true;
      return;
    }

    do {
      hasPendingOwnershipRefreshRef.current = false;
      isOwnershipRefreshInProgressRef.current = true;
      try {
        const ownedRestaurants = await getOwnedRestaurants(true, true, {
          forceRefresh: force,
        });
        const nextOwnedSpotIds = Array.from(
          new Set(
            (ownedRestaurants ?? [])
              .map((restaurant) => restaurant.id)
              .filter(Boolean),
          ),
        ).sort();

        setOwnedSpotIds(nextOwnedSpotIds);
        setHasOwnedStores(nextOwnedSpotIds.length > 0);

        const [myActiveOrdersCount, ownerPendingOrdersCount] = await Promise.all(
          [
            getMyActivePickupOrdersCount(),
            getPendingPickupOrdersCountForDiningSpots(nextOwnedSpotIds),
          ],
        );

        setActivePickupCount(myActiveOrdersCount);
        setPendingPickupCount(ownerPendingOrdersCount);
        lastOwnershipRefreshAtRef.current = Date.now();
      } catch {
        setHasOwnedStores(false);
        setActivePickupCount(0);
        setPendingPickupCount(0);
        setOwnedSpotIds([]);
      } finally {
        isOwnershipRefreshInProgressRef.current = false;
      }
    } while (hasPendingOwnershipRefreshRef.current);
  }, [user]);

  const ownershipRealtimeSubscriptions = useMemo(() => {
    if (!user?.id) return [];

    const ownerPickupSpecs = ownedSpotIds.map((spotId) => ({
      table: "pickup_orders",
      channelName: `pickup_orders_owner_${spotId}`,
      filter: `dining_spot_id=eq.${spotId}`,
    }));

    return [
      { table: "dining_spots", filter: `owner_id=eq.${user.id}` },
      { table: "restaurant_collaborators", filter: `user_id=eq.${user.id}` },
      { table: "pickup_orders", filter: `user_id=eq.${user.id}` },
      ...ownerPickupSpecs,
    ];
  }, [ownedSpotIds, user?.id]);

  // Re-check ownership every time the tab layout gains focus
  useFocusEffect(
    useCallback(() => {
      void checkOwnership();
    }, [checkOwnership]),
  );

  useRealtimeRefresh({
    tables: [],
    subscriptions: ownershipRealtimeSubscriptions,
    enabled: !!user,
    reconcileIntervalMs: 7000,
    onRefresh: () => {
      void checkOwnership(true);
    },
  });

  const screenOptions = useMemo(
    () => ({
      headerShown: false,
      tabBarActiveTintColor: theme.colors.primary,
      tabBarInactiveTintColor: theme.colors.textSecondary,
      tabBarStyle: isNavigating
        ? { display: "none" as const }
        : {
            backgroundColor: theme.colors.surface,
            borderTopColor: theme.colors.border,
            paddingBottom: 8 + Math.max(insets.bottom, 0),
            paddingTop: 8,
            height: 60 + Math.max(insets.bottom, 0),
          },
      tabBarLabelStyle: {
        fontSize: 12,
        fontWeight: "600" as const,
      },
    }),
    [theme, isNavigating, insets.bottom],
  );

  return (
    <Tabs initialRouteName="index" screenOptions={screenOptions}>
      <Tabs.Screen name="index" options={{ href: null }} />
      <Tabs.Screen name="preferences" options={{ href: null }} />
      <Tabs.Screen name="DiscussionScreen" options={{ href: null }} />

      {/* Visible tabs */}
      <Tabs.Screen
        name="map"
        options={{
          title: "Discover",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="map-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="for-you"
        options={{
          title: "For You",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="heart-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="favorites"
        options={{
          title: "Favorites",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="star-outline" size={size} color={color} />
          ),
        }}
      />
      {/* Dashboard tab - only visible if user has owned stores */}
      <Tabs.Screen
        name="dashboard"
        options={{
          title: "Dashboard",
          // Only show tab for users who have stores assigned
          href: hasOwnedStores ? "/(tabs)/dashboard" : null,
          tabBarBadge: hasOwnedStores && pendingPickupCount > 0 ? pendingPickupCount : undefined,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="storefront-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarBadge: activePickupCount > 0 ? activePickupCount : undefined,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="person-outline" size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
