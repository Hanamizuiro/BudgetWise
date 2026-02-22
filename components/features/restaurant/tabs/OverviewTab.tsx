import OptimizedImage from "@/components/common/OptimizedImage";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useDomainRealtime } from "@/hooks/useDomainRealtime";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import {
  DiningSpot,
  getCampusServiceById,
  getDiningSpotById,
  getDiningSpotLivePriceRange,
  getDiningSpotMenuItemIds,
} from "@/services/restaurantService";
import {
  type RealtimePayload,
} from "@/services/realtimeSync";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { CampusService } from "@/types";
import { getVersionedImageUrl } from "@/utils/image";
import { logger } from "@/utils/logger";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

// Union type for either dining spot or campus service
type SpotType = DiningSpot | CampusService;

// Helper to check if spot is a campus service
const isCampusService = (spot: SpotType): spot is CampusService => {
  return "service_category" in spot;
};

interface OverviewTabProps {
  spot: SpotType;
  useBottomSheet?: boolean; // Whether this is used in BottomSheet context
  scrollEnabled?: boolean;
}

// Helper to display price range - prioritize actual prices over static ranges
const getPriceRangeDisplay = (spot: SpotType): string => {
  // Prioritize calculated price_range_text from menu items
  if (spot.price_range_text && spot.price_range_text.trim() !== "") {
    return spot.price_range_text;
  }

  // If we have min_price and max_price but no text, format it
  if (spot.min_price != null && spot.max_price != null) {
    return `₱${Math.floor(spot.min_price)} - ₱${Math.floor(spot.max_price)}`;
  }

  return "Price not set";
};

export default function OverviewTab({
  spot: initialSpot,
  useBottomSheet = true,
  scrollEnabled = true,
}: OverviewTabProps) {
  const { theme } = useTheme();
  const [liveSpot, setLiveSpot] = useState<SpotType>(initialSpot);
  const spot = liveSpot;
  const refreshWithLivePriceRef = useRef(false);
  const isMountedRef = useRef(true);
  const menuItemIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    setLiveSpot(initialSpot);
  }, [initialSpot]);

  useEffect(() => {
    if (isCampusService(initialSpot)) {
      menuItemIdsRef.current = new Set();
      return;
    }

    let active = true;
    const loadMenuItemIds = async () => {
      const itemIds = await getDiningSpotMenuItemIds(initialSpot.id);
      if (!active) return;
      menuItemIdsRef.current = new Set(itemIds);
    };

    void loadMenuItemIds();

    return () => {
      active = false;
    };
  }, [initialSpot]);

  const refreshDiningSpot = useCallback(
    async (includeLivePrice = false) => {
      const freshSpot = await getDiningSpotById(initialSpot.id);
      if (!freshSpot || !isMountedRef.current) return;

      if (includeLivePrice) {
        const [livePrice, menuItemIds] = await Promise.all([
          getDiningSpotLivePriceRange(initialSpot.id),
          getDiningSpotMenuItemIds(initialSpot.id),
        ]);
        menuItemIdsRef.current = new Set(menuItemIds);
        if (livePrice && isMountedRef.current) {
          setLiveSpot((prev) => ({
            ...(prev as DiningSpot),
            ...freshSpot,
            min_price: livePrice.min_price,
            max_price: livePrice.max_price,
            price_range_text: livePrice.price_range_text,
          }));
          return;
        }
      }

      setLiveSpot((prev) => ({ ...(prev as DiningSpot), ...freshSpot }));
    },
    [initialSpot],
  );

  const refreshCampusService = useCallback(async () => {
    const freshService = await getCampusServiceById(initialSpot.id);
    if (!freshService || !isMountedRef.current) return;
    setLiveSpot((prev) => ({
      ...(prev as CampusService),
      ...freshService,
    }));
  }, [initialSpot.id]);

  const handleRealtimeEvent = useCallback(
    (payload: RealtimePayload) => {
      if (payload.table === "dining_spots") {
        const updatedSpot = payload.new as DiningSpot | null;
        if (updatedSpot && isMountedRef.current) {
          setLiveSpot((prev) => ({ ...(prev as DiningSpot), ...updatedSpot }));
        }
        return;
      }

      if (payload.table === "campus_services") {
        const updatedService = payload.new as CampusService | null;
        if (updatedService && isMountedRef.current) {
          setLiveSpot((prev) => ({
            ...(prev as CampusService),
            ...updatedService,
          }));
        }
        return;
      }

      if (
        payload.table === "menu_items" ||
        payload.table === "menu_sections" ||
        payload.table === "menu_item_variants" ||
        payload.table === "service_items"
      ) {
        refreshWithLivePriceRef.current = true;
      }
    },
    [],
  );

  const shouldRefreshFromRealtime = useCallback(
    (payload: RealtimePayload) => {
      if (payload.table === "service_items") {
        const serviceItem = (payload.new || payload.old) as
          | { dining_spot_id?: string | null; campus_service_id?: string | null }
          | null;
        return (
          serviceItem?.dining_spot_id === initialSpot.id ||
          serviceItem?.campus_service_id === initialSpot.id
        );
      }
      if (payload.table === "menu_item_variants") {
        if (isCampusService(initialSpot)) return false;
        const variant = (payload.new || payload.old) as
          | { menu_item_id?: string | null }
          | null;
        if (!variant?.menu_item_id) return false;
        const menuItemIds = menuItemIdsRef.current;
        if (menuItemIds.size === 0) return true;
        return menuItemIds.has(variant.menu_item_id);
      }
      return true;
    },
    [initialSpot.id],
  );

  useRealtimeRefresh({
    tables: [],
    enabled: !!initialSpot?.id,
    debounceMs: 220,
    subscriptions: [
      { table: "dining_spots", filter: `id=eq.${initialSpot.id}` },
      { table: "campus_services", filter: `id=eq.${initialSpot.id}` },
      { table: "reviews", filter: `dining_spot_id=eq.${initialSpot.id}` },
      { table: "service_items" },
    ],
    onEvent: handleRealtimeEvent,
    shouldRefresh: shouldRefreshFromRealtime,
    onRefresh: () => {
      const includeLivePrice = refreshWithLivePriceRef.current;
      refreshWithLivePriceRef.current = false;
      if (isCampusService(initialSpot)) {
        void refreshCampusService();
      } else {
        void refreshDiningSpot(includeLivePrice);
      }
    },
  });

  useDomainRealtime({
    domain: "menu",
    enabled: !!initialSpot?.id,
    bufferMs: 220,
    subscriptions: [
      { table: "menu_items", filter: `dining_spot_id=eq.${initialSpot.id}` },
      { table: "menu_sections", filter: `dining_spot_id=eq.${initialSpot.id}` },
      { table: "menu_item_variants" },
    ],
    onEvent: handleRealtimeEvent,
    shouldRefresh: shouldRefreshFromRealtime,
    onRefresh: () => {
      const includeLivePrice = refreshWithLivePriceRef.current;
      refreshWithLivePriceRef.current = false;
      if (isCampusService(initialSpot)) {
        void refreshCampusService();
      } else {
        void refreshDiningSpot(includeLivePrice);
      }
    },
  });

  const elevatedCardStyle = {
    borderColor: theme.colors.border,
    shadowColor: theme.colors.shadow || "#000",
    shadowOpacity: theme.isDark ? 0.24 : 0.08,
  };

  const handleOpenGCash = async () => {
    const digits = spot.phone ? spot.phone.replace(/\D/g, "") : "";
    const deepLinks = [
      digits ? `gcash://send?phone=${digits}` : null,
      "gcash://send",
      "gcash://",
    ].filter(Boolean) as string[];

    const storeUrl =
      Platform.OS === "ios"
        ? "itms-apps://itunes.apple.com/app/id520020791"
        : "market://details?id=com.globe.gcash.android";

    try {
      for (const url of deepLinks) {
        try {
          await Linking.openURL(url);
          return;
        } catch {
          // Try next deep link variant.
        }
      }

      // If GCash app is unavailable, send user to app store listing (not website).
      await Linking.openURL(storeUrl);
    } catch (error) {
      logger.error("[OverviewTab] Failed to open GCash:", error);
    }
  };

  // For BottomSheet context, just render content without scrolling (parent handles it)
  // For regular context, use ScrollView
  const content = (
    <View>
      {/* Restaurant Image - Only show in BottomSheet context and if image exists */}
      {useBottomSheet && "image_url" in spot && (spot as any).image_url && (
        <View
          style={[
            styles.imageContainer,
            {
              backgroundColor: theme.colors.surface,
              ...elevatedCardStyle,
            },
          ]}
        >
          <OptimizedImage
            source={
              getVersionedImageUrl(
                (spot as any).image_url,
                "updated_at" in spot
                  ? (spot.updated_at as string | undefined)
                  : null,
              ) ?? (spot as any).image_url
            }
            style={styles.image}
            contentFit="cover"
            fallbackIcon="restaurant"
            recyclingKey={`${spot.id}:${"updated_at" in spot ? (spot.updated_at as string | undefined) || (spot as any).image_url || "img" : (spot as any).image_url || "img"}`}
          />
          <LinearGradient
            colors={["transparent", "rgba(0,0,0,0.3)"]}
            style={styles.imageGradient}
          />
        </View>
      )}

      {/* Quick Info Cards Row - Price & Rating side by side for dining spots */}
      {!isCampusService(spot) && (
        <View style={styles.quickInfoRow}>
          {/* Price Card */}
          <View
            style={[
              styles.quickInfoCard,
              { backgroundColor: theme.colors.surface },
              elevatedCardStyle,
            ]}
          >
            <MaterialCommunityIcons
              name="tag-outline"
              size={20}
              color={theme.colors.primary}
            />
            <Text style={[styles.quickInfoValue, { color: theme.colors.text }]}>
              {getPriceRangeDisplay(spot)}
            </Text>
          </View>

          {/* Rating Card */}
          {spot.average_rating !== undefined && spot.average_rating > 0 && (
            <View
              style={[
                styles.quickInfoCard,
                { backgroundColor: theme.colors.surface },
                elevatedCardStyle,
              ]}
            >
              <Ionicons name="star" size={18} color="#FFC107" />
              <Text
                style={[styles.quickInfoValue, { color: theme.colors.text }]}
              >
                {spot.average_rating.toFixed(1)}
              </Text>
              <Text
                style={[
                  styles.quickInfoLabel,
                  { color: theme.colors.textSecondary, marginTop: 2 },
                ]}
              >
                ({spot.total_reviews || 0})
              </Text>
            </View>
          )}
        </View>
      )}

      {/* Food Category Section - Only for dining spots */}
      {!isCampusService(spot) &&
        (spot as DiningSpot).food_category &&
        (() => {
          const categories = (spot as DiningSpot)
            .food_category!.split(",")
            .map((c) => c.trim())
            .filter(Boolean);
          return (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <View
                  style={[
                    styles.sectionIconWrapper,
                    { backgroundColor: theme.colors.primary + "12" },
                  ]}
                >
                  <Ionicons
                    name="restaurant"
                    size={18}
                    color={theme.colors.primary}
                  />
                </View>
                <Text
                  style={[styles.sectionTitle, { color: theme.colors.text }]}
                >
                  Food Category
                </Text>
              </View>
              <View style={styles.categoryChipsContainer}>
                {categories.map((category, index) => (
                  <View
                    key={index}
                    style={[
                      styles.categoryChip,
                      {
                        backgroundColor: theme.colors.surface,
                        borderColor: theme.colors.border,
                        shadowColor: theme.colors.shadow || "#000",
                        shadowOpacity: theme.isDark ? 0.2 : 0.03,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.categoryChipText,
                        { color: theme.colors.text },
                      ]}
                    >
                      {category}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          );
        })()}

      {/* Service Category Section - Only for campus services */}
      {isCampusService(spot) &&
        spot.service_category &&
        (() => {
          const categories = spot.service_category
            .split(",")
            .map((c) => c.trim())
            .filter(Boolean);
          return (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <View
                  style={[
                    styles.sectionIconWrapper,
                    { backgroundColor: theme.colors.primary + "12" },
                  ]}
                >
                  <Ionicons
                    name="briefcase"
                    size={18}
                    color={theme.colors.primary}
                  />
                </View>
                <Text
                  style={[styles.sectionTitle, { color: theme.colors.text }]}
                >
                  Service {categories.length > 1 ? "Types" : "Type"}
                </Text>
              </View>
              <View style={styles.categoryChipsContainer}>
                {categories.map((category, index) => (
                  <View
                    key={index}
                    style={[
                      styles.categoryChip,
                      {
                        backgroundColor: theme.colors.surface,
                        borderColor: theme.colors.border,
                        shadowColor: theme.colors.shadow || "#000",
                        shadowOpacity: theme.isDark ? 0.2 : 0.03,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.categoryChipText,
                        { color: theme.colors.text },
                      ]}
                    >
                      {category
                        .replace(/_/g, " ")
                        .replace(/\b\w/g, (c) => c.toUpperCase())}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          );
        })()}

      {/* Description Section */}
      {spot.description && (
        <View
          style={[
            styles.descriptionCard,
            {
              backgroundColor: theme.colors.surface,
              ...elevatedCardStyle,
            },
          ]}
        >
          <View style={styles.sectionHeader}>
            <View
              style={[
                styles.sectionIconWrapper,
                { backgroundColor: theme.colors.info + "18" },
              ]}
            >
              <Ionicons
                name="information-circle"
                size={18}
                color={theme.colors.info}
              />
            </View>
            <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
              About
            </Text>
          </View>
          <Text style={[styles.description, { color: theme.colors.text }]}>
            {spot.description}
          </Text>
        </View>
      )}

      {/* Contact & Location Info Card */}
      <View
        style={[
          styles.infoCard,
          {
            backgroundColor: theme.colors.surface,
            ...elevatedCardStyle,
          },
        ]}
      >
        {/* Address Row */}
        {spot.address && (
          <SimplePressable
            style={[
              styles.infoRow,
              {
                borderBottomColor: theme.colors.border,
              },
            ]}
            onPress={() => {
              const query = encodeURIComponent(
                spot.address || `${spot.latitude},${spot.longitude}`,
              );
              const url = Platform.select({
                ios: `maps://app?q=${query}`,
                android: `geo:0,0?q=${query}`,
              });
              if (url) Linking.openURL(url).catch(() => {});
            }}
          >
            <View
              style={[styles.infoIconWrapper, { backgroundColor: "#FF572218" }]}
            >
              <Ionicons name="location" size={18} color="#FF5722" />
            </View>
            <View style={styles.infoContent}>
              <Text
                style={[
                  styles.infoLabel,
                  { color: theme.colors.textSecondary },
                ]}
              >
                Address
              </Text>
              <Text
                style={[styles.infoValue, { color: theme.colors.text }]}
                numberOfLines={2}
              >
                {spot.address}
              </Text>
            </View>
            <Ionicons
              name="chevron-forward"
              size={20}
              color={theme.colors.textSecondary}
            />
          </SimplePressable>
        )}

        {/* Phone Row */}
        {spot.phone && (
          <SimplePressable
            style={[
              styles.infoRow,
              {
                borderBottomColor: theme.colors.border,
              },
            ]}
            onPress={() => Linking.openURL(`tel:${spot.phone}`).catch(() => {})}
          >
            <View
              style={[
                styles.infoIconWrapper,
                { backgroundColor: theme.colors.success + "18" },
              ]}
            >
              <Ionicons name="call" size={18} color={theme.colors.success} />
            </View>
            <View style={styles.infoContent}>
              <Text
                style={[
                  styles.infoLabel,
                  { color: theme.colors.textSecondary },
                ]}
              >
                Phone
              </Text>
              <Text style={[styles.infoValue, { color: theme.colors.primary }]}>
                {spot.phone}
              </Text>
            </View>
            <Ionicons
              name="chevron-forward"
              size={20}
              color={theme.colors.textSecondary}
            />
          </SimplePressable>
        )}

        {/* GCash Row */}
        {spot.accepts_gcash && (
          <SimplePressable
            style={[
              styles.infoRow,
              {
                borderBottomColor: theme.colors.border,
              },
            ]}
            onPress={handleOpenGCash}
          >
            <View
              style={[styles.infoIconWrapper, { backgroundColor: "#00B14F18" }]}
            >
              <Ionicons name="wallet-outline" size={18} color="#00B14F" />
            </View>
            <View style={styles.infoContent}>
              <Text
                style={[
                  styles.infoLabel,
                  { color: theme.colors.textSecondary },
                ]}
              >
                GCash
              </Text>
              <Text style={[styles.infoValue, { color: theme.colors.primary }]}>
                {spot.phone ? `Pay via ${spot.phone}` : "GCash Available"}
              </Text>
            </View>
            <Ionicons
              name="open-outline"
              size={20}
              color={theme.colors.textSecondary}
            />
          </SimplePressable>
        )}

        {/* Website Row */}
        {spot.website && (
          <SimplePressable
            style={[
              styles.infoRow,
              {
                borderBottomColor: theme.colors.border,
              },
            ]}
            onPress={() => {
              const url = spot.website?.startsWith("http")
                ? spot.website
                : `https://${spot.website}`;
              Linking.openURL(url).catch((err: any) =>
                logger.error("[OverviewTab] Failed to open URL:", err),
              );
            }}
          >
            <View
              style={[
                styles.infoIconWrapper,
                { backgroundColor: theme.colors.info + "18" },
              ]}
            >
              <Ionicons name="globe" size={18} color={theme.colors.info} />
            </View>
            <View style={styles.infoContent}>
              <Text
                style={[
                  styles.infoLabel,
                  { color: theme.colors.textSecondary },
                ]}
              >
                Website
              </Text>
              <Text
                style={[styles.infoValue, { color: theme.colors.primary }]}
                numberOfLines={1}
              >
                {spot.website}
              </Text>
            </View>
            <Ionicons
              name="chevron-forward"
              size={20}
              color={theme.colors.textSecondary}
            />
          </SimplePressable>
        )}

        {/* Hours Row */}
        {spot.hours && (
          <View
            style={[
              styles.infoRow,
              {
                borderBottomColor: theme.colors.border,
              },
            ]}
          >
            <View
              style={[styles.infoIconWrapper, { backgroundColor: "#9C27B018" }]}
            >
              <Ionicons name="time" size={18} color="#9C27B0" />
            </View>
            <View style={styles.infoContent}>
              <Text
                style={[
                  styles.infoLabel,
                  { color: theme.colors.textSecondary },
                ]}
              >
                Hours
              </Text>
              <Text style={[styles.infoValue, { color: theme.colors.text }]}>
                {spot.hours}
              </Text>
            </View>
          </View>
        )}
      </View>

      {/* Foodpanda Button - Only for dining spots */}
      {!isCampusService(spot) && (spot as DiningSpot).foodpanda_url && (
        <SimplePressable
          style={[
            styles.foodpandaButton,
            {
              shadowOpacity: theme.isDark ? 0.2 : 0.3,
            },
          ]}
          onPress={() => {
            const url = (spot as DiningSpot).foodpanda_url;
            const cleaned = url?.startsWith("http") ? url : `https://${url}`;
            if (cleaned) {
              Linking.openURL(cleaned).catch((err: any) =>
                logger.error(
                  "[OverviewTab] Failed to open Foodpanda URL:",
                  err,
                ),
              );
            }
          }}
        >
          <Ionicons name="fast-food" size={20} color={theme.colors.textInverse} />
          <Text
            style={[styles.foodpandaButtonText, { color: theme.colors.textInverse }]}
          >
            Order on Foodpanda
          </Text>
          <Ionicons
            name="open-outline"
            size={18}
            color={theme.colors.textInverse}
          />
        </SimplePressable>
      )}
    </View>
  );

  // In BottomSheet, parent ScrollView handles scrolling
  if (useBottomSheet) {
    return content;
  }

  // Outside BottomSheet, wrap in ScrollView
  // Outside BottomSheet, wrap in ScrollView based on scrollEnabled
  if (scrollEnabled === false) {
    return (
      <View
        style={[
          styles.scrollContent,
          { backgroundColor: theme.colors.background },
        ]}
      >
        {content}
      </View>
    );
  }

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[
        styles.scrollContent,
        { backgroundColor: theme.colors.background },
      ]}
    >
      {content}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingBottom: 120,
    backgroundColor: "transparent", // Overridden by parent or theme
  },
  imageContainer: {
    position: "relative",
    marginBottom: 20, // Increased margin
    borderRadius: 0, // Edge to edge or ... let's keep it safe? No, let's keep radius but maybe less?
    // Actually, in bottom sheet it's usually edge-to-edge if at top, but here it's inside content.
    // Let's keep radius but add shadow.
    marginHorizontal: 20, // Add margin if we want it to look like a card inside
    marginTop: 20,
    overflow: "hidden",
    height: 180,
    // Shadow
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
    backgroundColor: "transparent",
  },
  image: {
    width: "100%",
    height: "100%",
    borderRadius: 0, // Container handles radius
  },
  imageGradient: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 60,
  },
  // Quick Info Cards - Premium
  quickInfoRow: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 24,
    paddingHorizontal: 20,
  },
  quickInfoCard: {
    flex: 1,
    flexDirection: "row",
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
    gap: 8,
    // Premium Shadow like About card
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  quickInfoIconWrapper: {
    marginBottom: 8,
    width: 40,
    height: 40,
    borderRadius: 20, // Circle
    backgroundColor: "transparent", // handled in JSX
    alignItems: "center",
    justifyContent: "center",
  },
  quickInfoValue: {
    fontSize: 16,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
  quickInfoLabel: {
    fontSize: 11,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  // Sections
  section: {
    marginBottom: 32,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
    gap: 12,
    paddingHorizontal: 20,
  },
  sectionIconWrapper: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
  categoryChipsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    paddingHorizontal: 20, // Align with content
    marginLeft: 0, // Reset indentation
  },
  categoryChip: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12, // Slightly less rounded for a "card" feel
    backgroundColor: "transparent",
    borderWidth: 1,
    borderColor: "transparent", // handled in JSX
    // Minimal shadow
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 2,
    elevation: 1,
  },
  categoryChipText: {
    fontSize: 13,
    fontWeight: "600",
  },
  // Description Card
  descriptionCard: {
    padding: 20,
    borderRadius: 16,
    marginBottom: 24,
    marginHorizontal: 20,
    backgroundColor: "transparent",
    // Shadow
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  description: {
    fontSize: 15,
    lineHeight: 24,
    marginLeft: 0, // Reset
    marginTop: 8,
  },
  // Info Card
  infoCard: {
    borderRadius: 16,
    marginBottom: 24,
    marginHorizontal: 20,
    overflow: "hidden",
    backgroundColor: "transparent",
    // Shadow
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    gap: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "transparent",
  },
  infoIconWrapper: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  infoContent: {
    flex: 1,
  },
  infoLabel: {
    fontSize: 11,
    fontWeight: "600",
    marginBottom: 2,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  infoValue: {
    fontSize: 15,
    fontWeight: "600",
  },
  // Foodpanda Button
  foodpandaButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#D70F64",
    paddingVertical: 18,
    paddingHorizontal: 24,
    borderRadius: 100, // Pill
    gap: 10,
    marginBottom: 32,
    marginHorizontal: 20,
    shadowColor: "#D70F64",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 6,
  },
  foodpandaButtonText: {
    fontSize: 16,
    fontWeight: "700",
    letterSpacing: 0.3,
  },
});
