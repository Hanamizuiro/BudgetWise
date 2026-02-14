import {
  RealtimePayload,
  subscribeToAdminUsersChanges,
  subscribeToAuditLogsChanges,
  subscribeToCampusServicesChanges,
  subscribeToDiningSpotsChanges,
  subscribeToFavorites,
  subscribeToMenuCategoriesChanges,
  subscribeToMenuItemsChanges,
  subscribeToOwnerRegistrationsChanges,
  subscribeToPriceReportsChanges,
  subscribeToReportsChanges,
  subscribeToReviewsChanges,
  subscribeToSalesTransactionsChanges,
  subscribeToSubmissionsChanges,
  subscribeToSupportMessagesChanges,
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
  
  // Actions
  setupGlobalSubscriptions: (userId: string) => void;
  setupAdminSubscriptions: () => void;
  cleanupAll: () => Promise<void>;
}

export const useRealtimeStore = create<RealtimeState>((set, get) => ({
  channels: new Map(),
  isConnected: false,
  lastEvent: null,

  setupGlobalSubscriptions: (userId: string) => {
    const { channels } = get();
    if (channels.has("global_notifications")) return;

    logger.log("[RealtimeStore] Setting up global subscriptions for user:", userId);

    // 1. User Notifications
    const notificationChannel = subscribeToUserNotifications(userId, (payload) => {
      logger.log("[RealtimeStore] Notification received:", payload.eventType);
      set({ 
        lastEvent: { 
          table: "user_notifications", 
          type: payload.eventType, 
          timestamp: Date.now(),
          payload: payload.new
        } 
      });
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
                ? { ...f, dining_spots: updatedSpot } 
                : f
            )
          }));
        }
      }

      set({ 
        lastEvent: { 
          table: "dining_spots", 
          type: payload.eventType, 
          timestamp: Date.now(),
          payload: payload.new
        } 
      });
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

      set({ 
        lastEvent: { 
          table: "reviews", 
          type: payload.eventType, 
          timestamp: Date.now(),
          payload: payload.new
        } 
      });
    });

    // 4. Favorites updates (other devices)
    const favoritesChannel = subscribeToFavorites(userId, (payload) => {
      logger.log("[RealtimeStore] Favorite change (source: data):", payload.eventType);
      const favoritesStore = useFavoritesStore.getState();
      
      // Refresh the whole list for simplicity on remote changes
      favoritesStore.initialize(userId);

      set({ 
        lastEvent: { 
          table: "favorites", 
          type: payload.eventType, 
          timestamp: Date.now(),
          payload: payload.new
        } 
      });
    });

    // 5. Menu Items & Categories
    const menuItemsChannel = subscribeToMenuItemsChanges((payload: RealtimePayload) => {
      logger.log("[RealtimeStore] Menu items change detected");
      set({ 
        lastEvent: { 
          table: "menu_items", 
          type: payload.eventType, 
          timestamp: Date.now(),
          payload: payload.new
        } 
      });
    });

    const menuCategoriesChannel = subscribeToMenuCategoriesChanges((payload: RealtimePayload) => {
      logger.log("[RealtimeStore] Menu categories change detected");
      set({ 
        lastEvent: { 
          table: "menu_sections", 
          type: payload.eventType, 
          timestamp: Date.now(),
          payload: payload.new
        } 
      });
    });

    // 6. Collaborators (optional but good for admin reactivity)
    // We only subscribe if we have a restaurant context, but here we can just add a placeholder 
    // or let it be handle manually if needed. 
    // Given the generic nature, we'll stop at global ones for now.

    set((state) => {
      const newChannels = new Map(state.channels);
      newChannels.set("global_notifications", notificationChannel);
      newChannels.set("global_dining_spots", diningSpotsChannel);
      newChannels.set("global_reviews", reviewsChannel);
      newChannels.set("global_favorites", favoritesChannel);
      newChannels.set("global_menu_items", menuItemsChannel);
      newChannels.set("global_menu_categories", menuCategoriesChannel);
      return { channels: newChannels, isConnected: true };
    });
  },

  setupAdminSubscriptions: () => {
    const { channels } = get();
    if (channels.has("admin_submissions")) return;

    logger.log("[RealtimeStore] Setting up admin subscriptions");

    const submissionsChannel = subscribeToSubmissionsChanges((payload) => {
      logger.log("[RealtimeStore] Admin Submission update:", payload.eventType);
      set({ 
        lastEvent: { 
          table: "restaurant_submissions", 
          type: payload.eventType, 
          timestamp: Date.now(),
          payload: payload.new
        } 
      });
    });

    const reportsChannel = subscribeToReportsChanges((payload) => {
      logger.log("[RealtimeStore] Admin Report update:", payload.eventType);
      set({ 
        lastEvent: { 
          table: "reports", 
          type: payload.eventType, 
          timestamp: Date.now(),
          payload: payload.new
        } 
      });
    });

    const supportChannel = subscribeToSupportMessagesChanges((payload) => {
      logger.log("[RealtimeStore] Admin Support Message update:", payload.eventType);
      set({ 
        lastEvent: { 
          table: "support_messages", 
          type: payload.eventType, 
          timestamp: Date.now(),
          payload: payload.new
        } 
      });
    });

    const auditChannel = subscribeToAuditLogsChanges((payload) => {
      logger.log("[RealtimeStore] Admin Audit Log update:", payload.eventType);
      set({ 
        lastEvent: { 
          table: "admin_audit_logs", 
          type: payload.eventType, 
          timestamp: Date.now(),
          payload: payload.new
        } 
      });
    });

    const priceReportsChannel = subscribeToPriceReportsChanges((payload) => {
        logger.log("[RealtimeStore] Admin Price Report update:", payload.eventType);
        set({ 
          lastEvent: { 
            table: "price_reports", 
            type: payload.eventType, 
            timestamp: Date.now(),
            payload: payload.new
          } 
        });
    });

    const ownersChannel = subscribeToOwnerRegistrationsChanges((payload) => {
        logger.log("[RealtimeStore] Admin Owner Registration update:", payload.eventType);
        set({ 
          lastEvent: { 
            table: "restaurant_owners", 
            type: payload.eventType, 
            timestamp: Date.now(),
            payload: payload.new
          } 
        });
    });

    const campusServicesChannel = subscribeToCampusServicesChanges((payload) => {
      logger.log("[RealtimeStore] Admin Campus Services update:", payload.eventType);
      set({ 
        lastEvent: { 
          table: "campus_services", 
          type: payload.eventType, 
          timestamp: Date.now(),
          payload: payload.new
        } 
      });
    });

    const usersChannel = subscribeToUsersChanges((payload) => {
      logger.log("[RealtimeStore] Admin Users update:", payload.eventType);
      set({ 
        lastEvent: { 
          table: "users_profiles", 
          type: payload.eventType, 
          timestamp: Date.now(),
          payload: payload.new
        } 
      });
    });

    const adminUsersChannel = subscribeToAdminUsersChanges((payload) => {
      logger.log("[RealtimeStore] Admin AdminUsers update:", payload.eventType);
      set({ 
        lastEvent: { 
          table: "admin_users", 
          type: payload.eventType, 
          timestamp: Date.now(),
          payload: payload.new
        } 
      });
    });

    const salesTransactionsChannel = subscribeToSalesTransactionsChanges((payload) => {
      logger.log("[RealtimeStore] Admin SalesTransactions update:", payload.eventType);
      set({ 
        lastEvent: { 
          table: "sales_transactions", 
          type: payload.eventType, 
          timestamp: Date.now(),
          payload: payload.new
        } 
      });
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
      return { channels: newChannels };
    });
  },

  cleanupAll: async () => {
    const { channels } = get();
    logger.log("[RealtimeStore] Cleaning up all channels");
    
    const channelPromises = Array.from(channels.values()).map(ch => unsubscribeChannel(ch));
    await Promise.all(channelPromises);
    
    set({ channels: new Map(), isConnected: false, lastEvent: null });
  },
}));
