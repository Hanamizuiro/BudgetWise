import { useCustomAlert } from "@/components/ui/CustomAlert";
import { useAuth } from "@/contexts/AuthContext";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import { subscribeToManagedTableSet } from "@/services/realtimeSync";
import { getOwnedRestaurants } from "@/services/restaurantService";
import { logger } from "@/utils/logger";
import { Stack, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

/**
 * Owner Area Layout
 * Screens for restaurant owners to manage their businesses
 */
export default function OwnerLayout() {
  const { user } = useAuth();
  const { showAlert, AlertComponent } = useCustomAlert();
  const router = useRouter();
  const [ownedDiningSpotIds, setOwnedDiningSpotIds] = useState<string[]>([]);
  const alertedPickupOrderIdsRef = useRef<Set<string>>(new Set());
  const lastPickupAlertAtRef = useRef(0);
  const isSpotRefreshInProgressRef = useRef(false);
  const hasPendingSpotRefreshRef = useRef(false);

  const pickupSubscriptionSpecs = useMemo(
    () =>
      ownedDiningSpotIds.map((diningSpotId) => ({
        table: "pickup_orders",
        channelName: `pickup_orders_changes_${diningSpotId}`,
        filter: `dining_spot_id=eq.${diningSpotId}`,
      })),
    [ownedDiningSpotIds],
  );

  const loadManagedDiningSpotIds = useCallback(
    async (forceRefresh = false) => {
      if (!user?.id) {
        setOwnedDiningSpotIds([]);
        return;
      }

      if (isSpotRefreshInProgressRef.current) {
        hasPendingSpotRefreshRef.current = true;
        return;
      }

      isSpotRefreshInProgressRef.current = true;
      do {
        hasPendingSpotRefreshRef.current = false;
        try {
          const ownedRestaurants = await getOwnedRestaurants(true, true, {
            forceRefresh,
          });
          const diningSpotIds = Array.from(
            new Set(ownedRestaurants.map((spot) => spot.id).filter(Boolean)),
          ).sort();
          setOwnedDiningSpotIds((prev) =>
            prev.length === diningSpotIds.length &&
            prev.every((value, index) => value === diningSpotIds[index])
              ? prev
              : diningSpotIds,
          );
        } catch (error) {
          logger.error("[OwnerLayout] Failed to initialize pickup alerts:", error);
        }
      } while (hasPendingSpotRefreshRef.current);
      isSpotRefreshInProgressRef.current = false;
    },
    [user?.id],
  );

  useEffect(() => {
    void loadManagedDiningSpotIds(true);
  }, [loadManagedDiningSpotIds]);

  useRealtimeRefresh({
    tables: [],
    enabled: !!user?.id,
    debounceMs: 260,
    subscriptions: user?.id
      ? [
          { table: "dining_spots", filter: `owner_id=eq.${user.id}` },
          { table: "restaurant_collaborators", filter: `user_id=eq.${user.id}` },
        ]
      : [],
    onRefresh: () => loadManagedDiningSpotIds(true),
  });

  useEffect(() => {
    if (!user?.id || pickupSubscriptionSpecs.length === 0) return;

    const managed = subscribeToManagedTableSet({
      id: `owner_pickup_alerts_${user.id}`,
      specs: pickupSubscriptionSpecs,
      callback: (payload) => {
        if (payload.eventType !== "INSERT") return;
        const nextOrder = payload.new as
          | {
              id?: string;
              status?: string;
              items_count?: number;
              total_amount?: number;
            }
          | null;

        if (!nextOrder?.id || nextOrder.status !== "pending") return;
        if (alertedPickupOrderIdsRef.current.has(nextOrder.id)) return;
        const now = Date.now();
        if (now - lastPickupAlertAtRef.current < 6000) return;

        alertedPickupOrderIdsRef.current.add(nextOrder.id);
        lastPickupAlertAtRef.current = now;

        const totalAmount =
          typeof nextOrder.total_amount === "number"
            ? `₱${nextOrder.total_amount.toFixed(2)}`
            : "new";
        const itemsCount =
          typeof nextOrder.items_count === "number"
            ? `${nextOrder.items_count} item${nextOrder.items_count === 1 ? "" : "s"}`
            : "new order";

        showAlert({
          title: "New Pickup Order",
          message: `Incoming ${itemsCount} totaling ${totalAmount}.`,
          buttons: [
            { text: "Later", style: "cancel" },
            {
              text: "View Orders",
              onPress: () =>
                router.push({
                  pathname: "/(owner)/pickup-orders",
                  params: { focusOrderId: nextOrder.id },
                }),
            },
          ],
        });
      },
      bufferMs: 300,
    });

    return () => {
      void managed.cleanup();
    };
  }, [pickupSubscriptionSpecs, router, showAlert, user?.id]);

  return (
    <>
      {AlertComponent}
      <Stack
        screenOptions={{
          headerShown: false,
          animation: "slide_from_right",
          gestureEnabled: true,
        }}
      />
    </>
  );
}
