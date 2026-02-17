import {
  subscribeToAdminUsersChanges,
  subscribeToAuditLogsChanges,
  subscribeToCampusServicesChanges,
  subscribeToDiningSpotsChanges,
  subscribeToFavorites,
  subscribeToOwnerRegistrationsChanges,
  subscribeToPriceReportsChanges,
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
    payload?: any;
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

    // 2. Global Dining Spots
    const diningSpotsChannel = subscribeToDiningSpotsChanges((payload) => {
      logger.log("[RealtimeStore] Dining spot update:", payload.eventType);
      
      // Update Favorites store if it cares about this spot
      if (payload.eventType === "UPDATE" || payload.eventType === "INSERT") {
        const updatedSpot: any = payload.new;
        const favoritesStore = useFavoritesStore.getState();
        
        // Check if this spot is in favorites
        if (favoritesStore.favoriteIds.has(updatedSpot.id)) {
          // Trigger a partial update in favorites store
          useFavoritesStore.setState((s) => ({
            favorites: s.favorites.map((f) => 
              f.dining_spot_id === updatedSpot.id 
                ? {
                    ...f,
                    dining_spots: f.dining_spots
                      ? { ...(f.dining_spots as Record<string, unknown>), ...(updatedSpot as Record<string, unknown>) }
                      : updatedSpot,
                  }
                : f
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
        publishRealtimeEvent(set, "restaurant_collaborators", payload);
      },
    );

    set((state) => {
      const newChannels = new Map(state.channels);
      newChannels.set("global_notifications", notificationChannel);
      newChannels.set("global_dining_spots", diningSpotsChannel);
      newChannels.set("global_reviews", reviewsChannel);
      newChannels.set("global_favorites", favoritesChannel);
      newChannels.set("global_user_collaborations", collaborationsChannel);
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
