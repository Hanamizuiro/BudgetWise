import {
  subscribeToAdminUsersChanges,
  subscribeToAuditLogsChanges,
  subscribeToCampusServicesChanges,
  subscribeToDiningSpotsChanges,
  subscribeToFavorites,
  subscribeToMenuCategoriesChanges,
  subscribeToMenuItemVariantsChanges,
  subscribeToMenuItemsChanges,
  subscribeToOwnerRegistrationsChanges,
  subscribeToPriceReportsChanges,
  subscribeToPickupOrdersChanges,
  subscribeToReportsChanges,
  subscribeToReviewsChanges,
  subscribeToSalesTransactionsChanges,
  subscribeToServiceItemsChanges,
  subscribeToSubmissionsChanges,
  subscribeToSupportMessagesChanges,
  subscribeToUserCollaborations,
  subscribeToUserNotifications,
  subscribeToUsersChanges,
  unsubscribeChannel
} from "@/services/realtimeSync";
import {
  type DiningSpot,
  invalidateCampusServiceCaches,
  invalidateDiningSpotCaches,
  invalidateOwnedRestaurantsCache,
} from "@/services/restaurantService";
import { logger } from "@/utils/logger";
import { RealtimeChannel } from "@supabase/supabase-js";
import { create } from "zustand";
import { useFavoritesStore } from "./favoritesStore";
import { useReviewsStore } from "./reviewsStore";

interface RealtimeState {
  // Active channels
  channels: Map<string, RealtimeChannel>;

  // Connection status
  isConnected: boolean;

  // Last event (can be used for reactive updates in components)
  lastEvent: {
    table: string;
    type: string;
    timestamp: number;
    payload?: unknown;
  } | null;
  // Per-table version counters for fine-grained subscriptions
  tableEventVersions: Record<string, number>;

  // Actions
  setupGlobalSubscriptions: (userId: string) => void;
  setupAdminSubscriptions: () => void;
  cleanupAll: () => Promise<void>;
}

type RealtimeEventPayload = {
  eventType: string;
  new?: unknown;
  old?: unknown;
};

type RealtimeEntityIds = {
  id?: string | null;
  dining_spot_id?: string | null;
  campus_service_id?: string | null;
  menu_item_id?: string | null;
};

const getRealtimeEntityIds = (payload: RealtimeEventPayload): RealtimeEntityIds => {
  const row = (payload.new ?? payload.old) as RealtimeEntityIds | null;
  return row || {};
};

const publishRealtimeEvent = (
  set: (
    partial:
      | Partial<RealtimeState>
      | ((state: RealtimeState) => Partial<RealtimeState>),
  ) => void,
  table: string,
  payload: RealtimeEventPayload,
) => {
  set((state) => ({
    lastEvent: {
      table,
      type: payload.eventType,
      timestamp: Date.now(),
      payload: payload.new,
    },
    tableEventVersions: {
      ...state.tableEventVersions,
      [table]: (state.tableEventVersions[table] || 0) + 1,
    },
  }));
};

export const useRealtimeTableVersion = (table: string) =>
  useRealtimeStore((state) => state.tableEventVersions[table] || 0);

export const useRealtimeStore = create<RealtimeState>((set, get) => ({
  channels: new Map(),
  isConnected: false,
  lastEvent: null,
  tableEventVersions: {},

  setupGlobalSubscriptions: (userId: string) => {
    const { channels } = get();
    if (channels.has("global_notifications")) return;

    logger.log("[RealtimeStore] Setting up global subscriptions for user:", userId);

    // 1. User Notifications
    const notificationChannel = subscribeToUserNotifications(userId, (payload) => {
      logger.log("[RealtimeStore] Notification received:", payload.eventType);
      publishRealtimeEvent(set, "user_notifications", payload);
    });

    // 1b. User Pickup Orders (status changes for badges/history refreshes)
    const pickupOrdersChannel = subscribeToPickupOrdersChanges(
      (payload) => {
        logger.log("[RealtimeStore] Pickup order update:", payload.eventType);
        publishRealtimeEvent(set, "pickup_orders", payload);
      },
      { userId },
    );

    // 2. Global Dining Spots
    const diningSpotsChannel = subscribeToDiningSpotsChanges((payload) => {
      logger.log("[RealtimeStore] Dining spot update:", payload.eventType);
      const { id } = getRealtimeEntityIds(payload);
      invalidateDiningSpotCaches(id, { clearPersistentCache: true });
      invalidateOwnedRestaurantsCache();
      
      // Update Favorites store if it cares about this spot
      if (payload.eventType === "UPDATE" || payload.eventType === "INSERT") {
        const updatedSpot = payload.new as DiningSpot | null;
        const updatedSpotId = updatedSpot?.id ?? null;
        if (!updatedSpotId) {
          publishRealtimeEvent(set, "dining_spots", payload);
          return;
        }
        const safeUpdatedSpot = updatedSpot as DiningSpot;
        const favoritesStore = useFavoritesStore.getState();
        
        // Check if this spot is in favorites
        if (favoritesStore.favoriteIds.has(updatedSpotId)) {
          // Trigger a partial update in favorites store
          useFavoritesStore.setState((s) => ({
            favorites: s.favorites.map((f) => 
              f.dining_spot_id === updatedSpotId
                ? (() => {
                    const mergedSpot: DiningSpot = f.dining_spots
                      ? ({
                          ...(f.dining_spots as Record<string, unknown>),
                          ...(safeUpdatedSpot as Record<string, unknown>),
                        } as DiningSpot)
                      : safeUpdatedSpot;
                    return {
                      ...f,
                      dining_spots: mergedSpot,
                    };
                  })()
                : f,
            )
          }));
        }
      }

      publishRealtimeEvent(set, "dining_spots", payload);
    });

    // 3. Global Reviews
    const reviewsChannel = subscribeToReviewsChanges((payload) => {
      logger.log("[RealtimeStore] Review update:", payload.eventType);
      
      const reviewsStore = useReviewsStore.getState();
      const restaurantId = reviewsStore.currentRestaurantId;
      
      // If we are currently viewing the restaurant that was reviewed
      const reviewRow = (payload.new || payload.old) as
        | { dining_spot_id?: string; campus_service_id?: string }
        | null;
      if (
        restaurantId &&
        reviewRow &&
        (reviewRow.dining_spot_id === restaurantId ||
          reviewRow.campus_service_id === restaurantId)
      ) {
        // Trigger a reload of reviews in the reviews store
        reviewsStore.loadReviews(restaurantId);
      }

      const { dining_spot_id, campus_service_id } = getRealtimeEntityIds(payload);
      if (dining_spot_id) {
        invalidateDiningSpotCaches(dining_spot_id, { clearPersistentCache: true });
      }
      if (campus_service_id) {
        invalidateCampusServiceCaches(campus_service_id, {
          clearPersistentCache: true,
        });
      }

      publishRealtimeEvent(set, "reviews", payload);
    });

    // 4. Favorites updates (other devices)
    const favoritesChannel = subscribeToFavorites(userId, (payload) => {
      logger.log("[RealtimeStore] Favorite change (source: data):", payload.eventType);
      const favoritesStore = useFavoritesStore.getState();
      
      // Refresh the whole list for simplicity on remote changes
      favoritesStore.initialize(userId);

      publishRealtimeEvent(set, "favorites", payload);
    });

    // 5. Collaborators (optional but good for admin reactivity)
    const collaborationsChannel = subscribeToUserCollaborations(
      userId,
      (payload) => {
        logger.log(
          "[RealtimeStore] Collaborator membership update:",
          payload.eventType,
        );
        invalidateOwnedRestaurantsCache();
        publishRealtimeEvent(set, "restaurant_collaborators", payload);
      },
    );

    // 6. Global Campus Services
    const campusServicesChannel = subscribeToCampusServicesChanges((payload) => {
      logger.log("[RealtimeStore] Campus service update:", payload.eventType);
      const { id } = getRealtimeEntityIds(payload);
      invalidateCampusServiceCaches(id, { clearPersistentCache: true });
      publishRealtimeEvent(set, "campus_services", payload);
    });

    // 7. Global Service Items
    const serviceItemsChannel = subscribeToServiceItemsChanges((payload) => {
      logger.log("[RealtimeStore] Service item update:", payload.eventType);
      const { campus_service_id, dining_spot_id } = getRealtimeEntityIds(payload);
      if (campus_service_id) {
        invalidateCampusServiceCaches(campus_service_id, {
          clearPersistentCache: true,
        });
      } else {
        invalidateCampusServiceCaches(undefined, { clearPersistentCache: true });
      }
      if (dining_spot_id) {
        invalidateDiningSpotCaches(dining_spot_id, {
          clearPersistentCache: true,
        });
      }
      publishRealtimeEvent(set, "service_items", payload);
    });

    // 8. Global Menu Items
    const menuItemsChannel = subscribeToMenuItemsChanges((payload) => {
      logger.log("[RealtimeStore] Menu item update:", payload.eventType);
      const { dining_spot_id } = getRealtimeEntityIds(payload);
      invalidateDiningSpotCaches(dining_spot_id, { clearPersistentCache: true });
      publishRealtimeEvent(set, "menu_items", payload);
    });

    // 9. Global Menu Sections
    const menuSectionsChannel = subscribeToMenuCategoriesChanges((payload) => {
      logger.log("[RealtimeStore] Menu section update:", payload.eventType);
      const { dining_spot_id } = getRealtimeEntityIds(payload);
      invalidateDiningSpotCaches(dining_spot_id, { clearPersistentCache: true });
      publishRealtimeEvent(set, "menu_sections", payload);
    });

    // 10. Global Menu Item Variants
    const menuItemVariantsChannel = subscribeToMenuItemVariantsChanges((payload) => {
      logger.log("[RealtimeStore] Menu item variant update:", payload.eventType);
      // Variant events don't include dining_spot_id directly; clear dining spot caches broadly.
      invalidateDiningSpotCaches(undefined, { clearPersistentCache: true });
      publishRealtimeEvent(set, "menu_item_variants", payload);
    });

    set((state) => {
      const newChannels = new Map(state.channels);
      newChannels.set("global_notifications", notificationChannel);
      newChannels.set("global_pickup_orders", pickupOrdersChannel);
      newChannels.set("global_dining_spots", diningSpotsChannel);
      newChannels.set("global_reviews", reviewsChannel);
      newChannels.set("global_favorites", favoritesChannel);
      newChannels.set("global_user_collaborations", collaborationsChannel);
      newChannels.set("global_campus_services", campusServicesChannel);
      newChannels.set("global_service_items", serviceItemsChannel);
      newChannels.set("global_menu_items", menuItemsChannel);
      newChannels.set("global_menu_sections", menuSectionsChannel);
      newChannels.set("global_menu_item_variants", menuItemVariantsChannel);
      return { channels: newChannels, isConnected: true };
    });
  },

  setupAdminSubscriptions: () => {
    const { channels } = get();
    if (channels.has("admin_submissions")) return;

    logger.log("[RealtimeStore] Setting up admin subscriptions");

    const submissionsChannel = subscribeToSubmissionsChanges((payload) => {
      logger.log("[RealtimeStore] Admin Submission update:", payload.eventType);
      publishRealtimeEvent(set, "restaurant_submissions", payload);
    });

    const reportsChannel = subscribeToReportsChanges((payload) => {
      logger.log("[RealtimeStore] Admin Report update:", payload.eventType);
      publishRealtimeEvent(set, "reports", payload);
    });

    const supportChannel = subscribeToSupportMessagesChanges((payload) => {
      logger.log("[RealtimeStore] Admin Support Message update:", payload.eventType);
      publishRealtimeEvent(set, "support_messages", payload);
    });

    const auditChannel = subscribeToAuditLogsChanges((payload) => {
      logger.log("[RealtimeStore] Admin Audit Log update:", payload.eventType);
      publishRealtimeEvent(set, "admin_audit_logs", payload);
    });

    const priceReportsChannel = subscribeToPriceReportsChanges((payload) => {
        logger.log("[RealtimeStore] Admin Price Report update:", payload.eventType);
        publishRealtimeEvent(set, "price_reports", payload);
    });

    const ownersChannel = subscribeToOwnerRegistrationsChanges((payload) => {
        logger.log("[RealtimeStore] Admin Owner Registration update:", payload.eventType);
        publishRealtimeEvent(set, "restaurant_owners", payload);
    });

    const campusServicesChannel = subscribeToCampusServicesChanges((payload) => {
      logger.log("[RealtimeStore] Admin Campus Services update:", payload.eventType);
      publishRealtimeEvent(set, "campus_services", payload);
    });

    const usersChannel = subscribeToUsersChanges((payload) => {
      logger.log("[RealtimeStore] Admin Users update:", payload.eventType);
      publishRealtimeEvent(set, "users_profiles", payload);
    });

    const adminUsersChannel = subscribeToAdminUsersChanges((payload) => {
      logger.log("[RealtimeStore] Admin AdminUsers update:", payload.eventType);
      publishRealtimeEvent(set, "admin_users", payload);
    });

    const salesTransactionsChannel = subscribeToSalesTransactionsChanges((payload) => {
      logger.log("[RealtimeStore] Admin SalesTransactions update:", payload.eventType);
      publishRealtimeEvent(set, "sales_transactions", payload);
    });

    const serviceItemsChannel = subscribeToServiceItemsChanges((payload) => {
      logger.log("[RealtimeStore] Admin ServiceItems update:", payload.eventType);
      publishRealtimeEvent(set, "service_items", payload);
    });

    set((state) => {
      const newChannels = new Map(state.channels);
      newChannels.set("admin_submissions", submissionsChannel);
      newChannels.set("admin_reports", reportsChannel);
      newChannels.set("admin_support", supportChannel);
      newChannels.set("admin_audit", auditChannel);
      newChannels.set("admin_price_reports", priceReportsChannel);
      newChannels.set("admin_owners", ownersChannel);
      newChannels.set("admin_campus_services", campusServicesChannel);
      newChannels.set("admin_users", usersChannel);
      newChannels.set("admin_admin_users", adminUsersChannel);
      newChannels.set("admin_sales_transactions", salesTransactionsChannel);
      newChannels.set("admin_service_items", serviceItemsChannel);
      return { channels: newChannels };
    });
  },

  cleanupAll: async () => {
    const { channels } = get();
    logger.log("[RealtimeStore] Cleaning up all channels");
    
    const channelPromises = Array.from(channels.values()).map(ch => unsubscribeChannel(ch));
    await Promise.all(channelPromises);
    
    set({
      channels: new Map(),
      isConnected: false,
      lastEvent: null,
      tableEventVersions: {},
    });
  },
}));
