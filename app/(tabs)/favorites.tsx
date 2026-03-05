import EmptyStateView from "@/components/common/EmptyState";
import OptimizedImage from "@/components/common/OptimizedImage";
import { RestaurantCardSkeleton } from "@/components/common/SkeletonLoader";
import SwipeableRow, { SwipeAction } from "@/components/common/SwipeableRow";
import RestaurantDetailScreen from "@/components/features/restaurant/RestaurantDetailScreen";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useFavorites } from "@/contexts/FavoritesContext";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import type { Favorite } from "@/services/favoritesService";
import {
  CampusService,
  DiningSpot,
  formatPriceRange,
} from "@/services/restaurantService";
import { useNetworkCompat as useNetwork } from "@/stores/networkStore";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { haptics } from "@/utils/haptics";
import { getVersionedImageUrl } from "@/utils/image";
import { FLASHLIST_CONFIG } from "@/utils/performance";
import { navigateToTab } from "@/utils/router";
import { Ionicons } from "@expo/vector-icons";
import { FlashList } from "@shopify/flash-list";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const FavoritesScreen: React.FC = () => {
  const {
    favorites,
    isLoading,
    isRefreshing,
    isLoadingMore,
    hasMore,
    totalCount,
    refreshFavorites,
    removeFavorite,
    loadMoreFavorites,
  } = useFavorites();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(
    () => createStyles(theme, insets.top, insets.bottom),
    [insets.bottom, insets.top, theme],
  );
  const { isOnline } = useNetwork();
  const _router = useRouter(); // Kept for potential future use
  const [selectedRestaurant, setSelectedRestaurant] =
    useState<DiningSpot | null>(null);
  const [detailModalVisible, setDetailModalVisible] = useState(false);

  // Use haptic-enabled pull-to-refresh hook
  const { isRefreshing: isHapticRefreshing, handleRefresh } =
    usePullToRefresh(refreshFavorites);

  // Auto-refresh when screen gains focus to ensure data consistency
  useFocusEffect(
    useCallback(() => {
      refreshFavorites();
    }, [refreshFavorites]),
  );

  const handleRemoveFavorite = async (diningSpotId: string) => {
    haptics.medium();
    await removeFavorite(diningSpotId);
  };

  const handleCardPress = (restaurant: DiningSpot) => {
    haptics.light();
    setSelectedRestaurant(restaurant);
    setDetailModalVisible(true);
  };

  const handleCloseDetail = () => {
    setDetailModalVisible(false);
    setSelectedRestaurant(null);
  };

  // Handle spot updates from detail screen
  const handleSpotUpdate = (updatedSpot: DiningSpot) => {
    // Update the selected restaurant with new data
    setSelectedRestaurant(updatedSpot);

    // Refresh favorites list to update the display
    refreshFavorites();
  };

  const renderFavoriteCard = ({ item }: { item: Favorite }) => {
    // Get restaurant data from either dining_spots or campus_services
    const rawRestaurant = item.dining_spots as DiningSpot | DiningSpot[] | null;
    const restaurant = Array.isArray(rawRestaurant)
      ? rawRestaurant[0]
      : rawRestaurant;

    // For campus service favorites, get from campus_services field
    const rawService = (item as Record<string, unknown>).campus_services as
      | CampusService
      | CampusService[]
      | null;
    const campusService = Array.isArray(rawService)
      ? rawService[0]
      : rawService;

    // Use whichever is available - cast to DiningSpot for shared property access
    const spot = (restaurant || campusService) as DiningSpot | null;

    // Safety check: if spot data is missing, skip rendering
    if (!spot) {
      return null;
    }

    // Determine spot type for removal
    const isCampusService = !restaurant && !!campusService;
    const showPriceBadge = !isCampusService;
    const showRating = spot.average_rating > 0;
    const imageSource =
      getVersionedImageUrl(
        spot.image_url,
        "updated_at" in spot ? (spot.updated_at as string | undefined) : null,
      ) || "https://via.placeholder.com/400x200";
    const recyclingKey = `${spot.id}:${"updated_at" in spot && spot.updated_at ? spot.updated_at : spot.image_url || "img"}`;

    // Swipe actions for removing favorite
    const spotId = spot.id;
    const rightActions: SwipeAction[] = [
      {
        icon: "trash-outline",
        backgroundColor: theme.colors.error,
        onPress: () => handleRemoveFavorite(spotId),
      },
    ];

    return (
      <SwipeableRow rightActions={rightActions}>
        <SimplePressable
          style={[
            styles.card,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
              ...theme.shadows.md,
            },
          ]}
          onPress={() => handleCardPress(spot)}
          accessibilityRole="button"
          accessibilityLabel={`${spot.name}${spot.average_rating ? `, rated ${spot.average_rating.toFixed(1)} stars` : ""}, saved to favorites`}
          accessibilityHint="Double tap to view details. Swipe left to remove."
        >
          {/* Image with gradient overlay */}
          <View style={styles.imageContainer}>
            <OptimizedImage
              source={imageSource}
              style={styles.cardImage}
              contentFit="cover"
              fallbackIcon={
                isCampusService ? "construct-outline" : "restaurant-outline"
              }
              recyclingKey={recyclingKey}
            />
            {/* Favorite button overlay - tap to remove */}
            <SimplePressable
              style={[
                styles.favoriteOverlay,
                theme.shadows.sm,
                { backgroundColor: theme.colors.surface },
              ]}
              onPress={(e) => {
                e.stopPropagation();
                handleRemoveFavorite(spotId);
              }}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${spot.name} from favorites`}
            >
              <Ionicons name="heart" size={20} color={theme.colors.error} />
            </SimplePressable>
          </View>

          {/* Content Section */}
          <View style={styles.cardContent}>
            <Text
              style={[styles.cardTitle, { color: theme.colors.text }]}
              numberOfLines={1}
            >
              {spot.name}
            </Text>

            {/* Info Row */}
            {showPriceBadge || showRating ? (
              <View style={styles.infoRow}>
                {/* Price Badge */}
                {showPriceBadge ? (
                  <View
                    style={[
                      styles.priceBadge,
                      { backgroundColor: theme.colors.primary },
                    ]}
                  >
                    <Ionicons
                      name="cash-outline"
                      size={14}
                      color={theme.colors.textInverse}
                    />
                    <Text style={styles.priceBadgeText}>
                      {formatPriceRange(spot)}
                    </Text>
                  </View>
                ) : null}

                {/* Rating */}
                {showRating ? (
                  <View style={styles.ratingBadge}>
                    <Ionicons
                      name="star"
                      size={14}
                      color={theme.colors.accent}
                    />
                    <Text
                      style={[
                        styles.ratingBadgeText,
                        { color: theme.colors.text },
                      ]}
                    >
                      {spot.average_rating.toFixed(1)}
                    </Text>
                    <Text
                      style={[
                        styles.reviewCount,
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      ({spot.total_reviews})
                    </Text>
                  </View>
                ) : null}
              </View>
            ) : null}

            {/* Description */}
            {spot.description ? (
              <Text
                style={[
                  styles.descriptionText,
                  { color: theme.colors.textSecondary },
                ]}
                numberOfLines={1}
              >
                {spot.description}
              </Text>
            ) : null}

            {/* Food Category or Service Category */}
            {spot.food_category ||
            (campusService &&
              "service_category" in campusService &&
              campusService.service_category) ? (
              <View style={styles.cuisineRow}>
                <Ionicons
                  name={
                    isCampusService ? "construct-outline" : "restaurant-outline"
                  }
                  size={14}
                  color={theme.colors.textSecondary}
                />
                <Text
                  style={[
                    styles.cuisineText,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  {spot.food_category ||
                    (campusService && "service_category" in campusService
                      ? String(campusService.service_category)
                      : "")}
                </Text>
              </View>
            ) : null}
          </View>
        </SimplePressable>
      </SwipeableRow>
    );
  };

  const renderEmptyState = () => (
    <EmptyStateView
      icon={isOnline ? "heart-outline" : "cloud-offline-outline"}
      variant={isOnline ? "empty" : "offline"}
      title={isOnline ? "No Favorites Yet" : "Favorites Offline"}
      description={
        isOnline
          ? "Save spots you love to build your quick-access list."
          : "You're offline. Reconnect to sync favorites and find new spots."
      }
      action={{
        label: isOnline ? "Explore Food Spots" : "Retry Sync",
        onPress: () =>
          isOnline ? navigateToTab("/(tabs)/map") : refreshFavorites(),
        icon: isOnline ? "compass-outline" : "refresh-outline",
        variant: isOnline ? "primary" : "ghost",
      }}
      compact
    />
  );

  if (isLoading) {
    return (
      <View
        style={[styles.container, { backgroundColor: theme.colors.background }]}
      >
        <View
          style={[
            styles.header,
            {
              backgroundColor: theme.colors.surface,
              borderBottomColor: theme.colors.border,
            },
          ]}
        >
          <View>
            <Text style={[styles.headerTitle, { color: theme.colors.text }]}>
              My Favorites
            </Text>
            <Text
              style={[
                styles.headerSubtitle,
                { color: theme.colors.textSecondary },
              ]}
            >
              Loading saved spots...
            </Text>
          </View>
        </View>
        <View style={styles.skeletonContainer}>
          <RestaurantCardSkeleton />
          <RestaurantCardSkeleton />
          <RestaurantCardSkeleton />
        </View>
      </View>
    );
  }

  return (
    <View
      style={[styles.container, { backgroundColor: theme.colors.background }]}
    >
      <View
        style={[
          styles.header,
          {
            backgroundColor: theme.colors.surface,
            borderBottomColor: theme.colors.border,
          },
        ]}
      >
        <View>
          <View style={styles.headerTitleRow}>
            <Text style={[styles.headerTitle, { color: theme.colors.text }]}>
              My Favorites
            </Text>
          </View>
          <Text
            style={[
              styles.headerSubtitle,
              { color: theme.colors.textSecondary },
            ]}
          >
            {totalCount > 0 ? `${totalCount} saved spots` : "Saved spots"}
          </Text>
        </View>
        <View
          style={[styles.countBadge, { backgroundColor: theme.colors.primary }]}
        >
          <Ionicons name="heart" size={16} color={theme.colors.textInverse} />
          <Text style={styles.countText}>{totalCount}</Text>
        </View>
      </View>
      <FlashList
        data={favorites}
        extraData={favorites} // Ensure re-render when favorites change
        renderItem={renderFavoriteCard}
        keyExtractor={(item) => item.id}
        estimatedItemSize={120}
        contentContainerStyle={[styles.listContent]}
        ListEmptyComponent={renderEmptyState}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing || isHapticRefreshing}
            onRefresh={handleRefresh}
            colors={[theme.colors.primary]}
            tintColor={theme.colors.primary}
            progressBackgroundColor={theme.colors.surface}
          />
        }
        onEndReached={() => {
          if (hasMore && !isLoadingMore) {
            loadMoreFavorites();
          }
        }}
        onEndReachedThreshold={0.5}
        ListFooterComponent={() => {
          if (isLoadingMore) {
            return (
              <View style={styles.loadingFooter}>
                <ActivityIndicator size="small" color={theme.colors.primary} />
                <Text
                  style={[
                    styles.loadingText,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  Loading more...
                </Text>
              </View>
            );
          }
          return null;
        }}
        showsVerticalScrollIndicator={false}
        {...FLASHLIST_CONFIG}
      />

      {/* Restaurant Detail Modal */}
      <Modal
        visible={detailModalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={handleCloseDetail}
      >
        {selectedRestaurant ? (
          <RestaurantDetailScreen
            spot={selectedRestaurant}
            onClose={handleCloseDetail}
            onSpotUpdate={handleSpotUpdate}
            onLocateOnMap={() => navigateToTab("/(tabs)/map")}
          />
        ) : null}
      </Modal>
    </View>
  );
};

const createStyles = (
  theme: { colors: Record<string, string> },
  topInset: number,
  bottomInset: number,
) =>
  StyleSheet.create({
    container: {
      flex: 1,
    },
    header: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      paddingHorizontal: 20,
      paddingTop: Math.max(topInset + 12, 52),
      paddingBottom: 16,
      borderBottomWidth: 1,
    },
    headerTitle: {
      fontSize: 28,
      fontWeight: "bold",
    },
    headerTitleRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    headerSubtitle: {
      fontSize: 14,
      marginTop: 4,
    },
    countBadge: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 20,
    },
    countText: {
      fontSize: 14,
      fontWeight: "bold",
      color: theme.colors.textInverse,
      marginLeft: 6,
    },
    listContent: {
      paddingHorizontal: 16,
      paddingTop: 16,
      paddingBottom: 96 + Math.max(bottomInset, 0),
    },
    emptyListContent: {
      flexGrow: 1,
    },

    // Card styles - redesigned
    card: {
      borderRadius: 16,
      marginBottom: 12,
      overflow: "hidden",
      borderWidth: 1,
    },
    imageContainer: {
      position: "relative",
      width: "100%",
      height: 140,
    },
    cardImage: {
      width: "100%",
      height: 140,
      resizeMode: "cover",
    },
    favoriteOverlay: {
      position: "absolute",
      top: 12,
      right: 12,
      width: 34,
      height: 34,
      borderRadius: 17,
      alignItems: "center",
      justifyContent: "center",
    },
    cardContent: {
      padding: 12,
    },
    cardTitle: {
      fontSize: 16,
      fontWeight: "bold",
      marginBottom: 8,
      lineHeight: 21,
    },

    // Info row with badges
    infoRow: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 8,
      gap: 8,
    },
    priceBadge: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 8,
      paddingVertical: 5,
      borderRadius: 10,
      gap: 4,
    },
    priceBadgeText: {
      fontSize: 12,
      fontWeight: "600",
      color: theme.colors.textInverse,
    },
    ratingBadge: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
    },
    ratingBadgeText: {
      fontSize: 12,
      fontWeight: "600",
    },
    reviewCount: {
      fontSize: 11,
    },

    // Description
    descriptionText: {
      fontSize: 13,
      lineHeight: 18,
      marginBottom: 6,
    },

    // Cuisine row
    cuisineRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    cuisineText: {
      fontSize: 12,
      fontStyle: "italic",
    },

    // Empty state
    emptyContainer: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      paddingHorizontal: 40,
    },
    emptyIconContainer: {
      width: 120,
      height: 120,
      borderRadius: 60,
      backgroundColor: theme.colors.backgroundSecondary,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 24,
    },
    emptyTitle: {
      fontSize: 24,
      fontWeight: "bold",
      marginBottom: 12,
      textAlign: "center",
    },
    emptySubtitle: {
      fontSize: 16,
      lineHeight: 24,
      textAlign: "center",
    },

    // Loading state - now used for footer only
    loadingText: {
      fontSize: 16,
      marginTop: 16,
    },

    // Skeleton loading container
    skeletonContainer: {
      flex: 1,
      padding: 16,
      gap: 16,
    },

    // Pagination footer
    loadingFooter: {
      paddingVertical: 20,
      alignItems: "center",
      justifyContent: "center",
      flexDirection: "row",
      gap: 10,
    },
  });

export default FavoritesScreen;
