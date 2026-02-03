/**
 * Menu & Spot Recommendations Service
 *
 * Provides personalized recommendations for:
 * - MENU ITEMS based on user's food category preferences
 * - DINING SPOTS based on preferences and random discovery
 */

import { logger } from "@/utils/logger";
import { MenuItem } from "./menuService";
import { loadPreferences } from "./preferencesService";
import { DiningSpot } from "./restaurantService";
import { supabase } from "./supabase";

// ============================================================================
// Types
// ============================================================================

export interface MenuRecommendation {
  item: MenuItem;
  spotName: string;
  spotId: string;
  spotImage?: string | null; // Fallback image from the spot
  reason: string;
  score: number;
}

export interface SpotRecommendation {
  spot: DiningSpot;
  reason: string;
  score: number;
}

export interface MenuRecommendationSection {
  title: string;
  subtitle: string;
  icon: string;
  recommendations: MenuRecommendation[];
}

export interface SpotRecommendationSection {
  title: string;
  subtitle: string;
  icon: string;
  recommendations: SpotRecommendation[];
}

export type ForYouSection =
  | { type: "menu"; data: MenuRecommendationSection }
  | { type: "spot"; data: SpotRecommendationSection };

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Shuffle array using Fisher-Yates algorithm
 */
function shuffleArray<T>(array: T[]): T[] {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

/**
 * Calculate recommendation score for menu items
 */
function calculateMenuScore(
  item: MenuItem,
  factors: {
    categoryMatch?: boolean;
    priceMatch?: boolean;
    isPopular?: boolean;
  },
): number {
  let score = 50;

  if (factors.categoryMatch) score += 30;
  if (factors.priceMatch) score += 20;
  if (factors.isPopular) score += 15;
  if (item.is_available) score += 10;

  return score;
}

// ============================================================================
// Main Functions
// ============================================================================

/**
 * Fetch all menu items with spot info for recommendations
 */
async function fetchAllMenuItems(): Promise<
  (MenuItem & {
    spot_name: string;
    spot_id: string;
    spot_image?: string | null;
  })[]
> {
  try {
    const { data, error } = await supabase
      .from("menu_items")
      .select(
        `
        *,
        dining_spots!inner (
          id,
          name,
          image_url
        )
      `,
      )
      .eq("is_available", true)
      .limit(500);

    if (error) {
      logger.error("[MenuRecommendations] Error fetching menu items:", error);
      return [];
    }

    return (data || []).map((item) => ({
      ...item,
      spot_name: (item.dining_spots as { name: string })?.name || "Unknown",
      spot_id: (item.dining_spots as { id: string })?.id || item.dining_spot_id,
      spot_image:
        (item.dining_spots as { image_url: string | null })?.image_url || null,
    }));
  } catch (error) {
    logger.error("[MenuRecommendations] Exception fetching menu items:", error);
    return [];
  }
}

/**
 * Get menu items matching user's food category preferences
 */
export async function getPreferenceBasedMenuItems(
  userId: string,
  limit: number = 10,
): Promise<MenuRecommendation[]> {
  try {
    const preferences = await loadPreferences(userId);
    if (preferences.length === 0) {
      return [];
    }

    const allItems = await fetchAllMenuItems();
    if (allItems.length === 0) return [];

    // Match items based on category preferences
    const matchedItems = allItems.filter((item) => {
      const itemName = item.name?.toLowerCase() || "";
      const itemDesc = item.description?.toLowerCase() || "";
      const dietaryTags = (item.dietary_tags || []).map((t) => t.toLowerCase());

      return preferences.some((pref) => {
        const prefLower = pref.toLowerCase();
        return (
          itemName.includes(prefLower) ||
          itemDesc.includes(prefLower) ||
          dietaryTags.includes(prefLower)
        );
      });
    });

    // Score and sort
    const recommendations = matchedItems.map((item) => ({
      item,
      spotName: item.spot_name,
      spotId: item.spot_id,
      spotImage: item.spot_image,
      reason: `Matches your preferences`,
      score: calculateMenuScore(item, {
        categoryMatch: true,
        isPopular: item.is_popular,
      }),
    }));

    return recommendations.sort((a, b) => b.score - a.score).slice(0, limit);
  } catch (error) {
    logger.error(
      "[MenuRecommendations] Error getting preference-based items:",
      error,
    );
    return [];
  }
}

/**
 * Get budget-friendly menu items (under ₱50)
 */
export async function getBudgetFriendlyMenuItems(
  limit: number = 10,
): Promise<MenuRecommendation[]> {
  try {
    const { data, error } = await supabase
      .from("menu_items")
      .select(
        `
        *,
        dining_spots!inner (
          id,
          name,
          image_url
        )
      `,
      )
      .eq("is_available", true)
      .lte("price", 50)
      .order("price", { ascending: true })
      .limit(limit);

    if (error) {
      logger.error("[MenuRecommendations] Error fetching budget items:", error);
      return [];
    }

    return (data || []).map((item) => ({
      item,
      spotName: (item.dining_spots as { name: string })?.name || "Unknown",
      spotId: (item.dining_spots as { id: string })?.id || item.dining_spot_id,
      spotImage:
        (item.dining_spots as { image_url: string | null })?.image_url || null,
      reason: `₱${item.price} • Great value`,
      score: calculateMenuScore(item, { priceMatch: true }),
    }));
  } catch (error) {
    logger.error(
      "[MenuRecommendations] Exception fetching budget items:",
      error,
    );
    return [];
  }
}

/**
 * Get popular menu items
 */
export async function getPopularMenuItems(
  limit: number = 10,
): Promise<MenuRecommendation[]> {
  try {
    const { data, error } = await supabase
      .from("menu_items")
      .select(
        `
        *,
        dining_spots!inner (
          id,
          name,
          image_url
        )
      `,
      )
      .eq("is_available", true)
      .eq("is_popular", true)
      .limit(limit);

    if (error) {
      logger.error(
        "[MenuRecommendations] Error fetching popular items:",
        error,
      );
      return [];
    }

    return (data || []).map((item) => ({
      item,
      spotName: (item.dining_spots as { name: string })?.name || "Unknown",
      spotId: (item.dining_spots as { id: string })?.id || item.dining_spot_id,
      spotImage:
        (item.dining_spots as { image_url: string | null })?.image_url || null,
      reason: `Popular at ${(item.dining_spots as { name: string })?.name || "this spot"}`,
      score: calculateMenuScore(item, { isPopular: true }),
    }));
  } catch (error) {
    logger.error(
      "[MenuRecommendations] Exception fetching popular items:",
      error,
    );
    return [];
  }
}

/**
 * Get random menu items for discovery
 */
export async function getRandomMenuItems(
  limit: number = 10,
): Promise<MenuRecommendation[]> {
  try {
    // Fetch more items than needed, then shuffle and pick random ones
    const { data, error } = await supabase
      .from("menu_items")
      .select(
        `
        *,
        dining_spots!inner (
          id,
          name,
          image_url
        )
      `,
      )
      .eq("is_available", true)
      .limit(100); // Fetch more to get variety

    if (error) {
      logger.error("[MenuRecommendations] Error fetching random items:", error);
      return [];
    }

    // Shuffle and take random items
    const shuffled = shuffleArray(data || []);
    const randomItems = shuffled.slice(0, limit);

    return randomItems.map((item) => ({
      item,
      spotName: (item.dining_spots as { name: string })?.name || "Unknown",
      spotId: (item.dining_spots as { id: string })?.id || item.dining_spot_id,
      spotImage:
        (item.dining_spots as { image_url: string | null })?.image_url || null,
      reason: `Try something new!`,
      score: 50,
    }));
  } catch (error) {
    logger.error(
      "[MenuRecommendations] Exception fetching random items:",
      error,
    );
    return [];
  }
}

// ============================================================================
// Store/Spot Recommendation Functions
// ============================================================================

/**
 * Normalize category for comparison
 * Handles variations like "Coffee & Filipino" matching "Coffee"
 */
function normalizeCategory(category: string): string[] {
  // Split by common separators and trim
  const parts = category
    .toLowerCase()
    .split(/[&,\/]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  return parts;
}

/**
 * Check if a spot's food category matches any user preference
 * Uses strict matching: the food_category must contain or equal one of the preferences
 */
function categoryMatchesPreferences(
  foodCategory: string | null | undefined,
  preferences: string[],
): { matches: boolean; matchedPreference?: string } {
  if (!foodCategory) return { matches: false };

  // Normalize the spot's category into parts
  const categoryParts = normalizeCategory(foodCategory);

  // Check each preference
  for (const pref of preferences) {
    const prefLower = pref.toLowerCase().trim();

    // Direct match: category equals preference
    if (foodCategory.toLowerCase() === prefLower) {
      return { matches: true, matchedPreference: pref };
    }

    // Part match: one of the category parts equals preference
    // e.g., "Coffee & Filipino" matches "Coffee" or "Filipino"
    if (categoryParts.includes(prefLower)) {
      return { matches: true, matchedPreference: pref };
    }

    // Reverse check: preference contains category part
    // e.g., preference "Coffee" matches category "Coffee & Snacks"
    for (const part of categoryParts) {
      if (part === prefLower) {
        return { matches: true, matchedPreference: pref };
      }
    }
  }

  return { matches: false };
}

/**
 * Get stores matching user's food category preferences
 * Uses strict food_category matching only - no fuzzy name/description matching
 */
export async function getPreferenceBasedSpots(
  userId: string,
  limit: number = 8,
): Promise<SpotRecommendation[]> {
  try {
    const preferences = await loadPreferences(userId);
    if (preferences.length === 0) {
      logger.log("[MenuRecommendations] No preferences found for user");
      return [];
    }

    logger.log(
      "[MenuRecommendations] User preferences:",
      preferences.join(", "),
    );

    // Fetch dining spots
    const { data, error } = await supabase
      .from("dining_spots")
      .select("*")
      .eq("is_visible", true)
      .limit(100);

    if (error) {
      logger.error("[MenuRecommendations] Error fetching spots:", error);
      return [];
    }

    // Strict matching: only match based on food_category field
    const matchedSpots: { spot: DiningSpot; matchedPref: string }[] = [];

    for (const spot of data || []) {
      const matchResult = categoryMatchesPreferences(
        spot.food_category,
        preferences,
      );
      if (matchResult.matches) {
        matchedSpots.push({
          spot: spot as DiningSpot,
          matchedPref: matchResult.matchedPreference || "",
        });
      }
    }

    logger.log(
      `[MenuRecommendations] Found ${matchedSpots.length} spots matching preferences`,
    );

    // Score and sort - include matched preference in reason
    const recommendations = matchedSpots.map(({ spot, matchedPref }) => ({
      spot,
      reason: matchedPref
        ? `${matchedPref} • Matches your preferences`
        : "Matches your preferences",
      score: 70 + (spot.average_rating || 0) * 5,
    }));

    return recommendations.sort((a, b) => b.score - a.score).slice(0, limit);
  } catch (error) {
    logger.error(
      "[MenuRecommendations] Error getting preference spots:",
      error,
    );
    return [];
  }
}

/**
 * Get random stores for discovery
 */
export async function getRandomSpots(
  limit: number = 8,
): Promise<SpotRecommendation[]> {
  try {
    const { data, error } = await supabase
      .from("dining_spots")
      .select("*")
      .eq("is_visible", true)
      .limit(100);

    if (error) {
      logger.error("[MenuRecommendations] Error fetching random spots:", error);
      return [];
    }

    // Shuffle and take random spots
    const shuffled = shuffleArray(data || []);
    const randomSpots = shuffled.slice(0, limit);

    return randomSpots.map((spot) => ({
      spot: spot as DiningSpot,
      reason: `Discover something new`,
      score: 50,
    }));
  } catch (error) {
    logger.error(
      "[MenuRecommendations] Exception fetching random spots:",
      error,
    );
    return [];
  }
}

/**
 * Get all menu recommendation sections for the For You page
 * @deprecated Use getAllForYouSections instead for combined menu + spot sections
 */
export async function getAllMenuRecommendationSections(
  userId?: string,
): Promise<MenuRecommendationSection[]> {
  const sections: MenuRecommendationSection[] = [];

  try {
    // 1. Based on your preferences (if user logged in and has preferences)
    if (userId) {
      const preferenceItems = await getPreferenceBasedMenuItems(userId, 8);
      if (preferenceItems.length > 0) {
        sections.push({
          title: "For You",
          subtitle: "Based on your preferences",
          icon: "sparkles",
          recommendations: preferenceItems,
        });
      }
    }

    // 2. Popular Items
    const popularItems = await getPopularMenuItems(8);
    if (popularItems.length > 0) {
      sections.push({
        title: "Popular Picks",
        subtitle: "Crowd favorites",
        icon: "flame",
        recommendations: popularItems,
      });
    }

    // 3. Budget-Friendly
    const budgetItems = await getBudgetFriendlyMenuItems(8);
    if (budgetItems.length > 0) {
      sections.push({
        title: "Budget-Friendly",
        subtitle: "Under ₱50",
        icon: "wallet",
        recommendations: budgetItems,
      });
    }

    // 4. Discover Something New (Random)
    const randomItems = await getRandomMenuItems(8);
    if (randomItems.length > 0) {
      sections.push({
        title: "Discover",
        subtitle: "Try something new",
        icon: "shuffle",
        recommendations: randomItems,
      });
    }

    return sections;
  } catch (error) {
    logger.error("[MenuRecommendations] Error getting all sections:", error);
    return [];
  }
}

/**
 * Get all For You sections - combined menu items and stores
 * Returns a mix of preference-based menus, random menus, preference-based stores, and random stores
 */
export async function getAllForYouSections(
  userId?: string,
): Promise<ForYouSection[]> {
  const sections: ForYouSection[] = [];

  try {
    // 1. "For You" menu items based on preferences
    if (userId) {
      const preferenceItems = await getPreferenceBasedMenuItems(userId, 8);
      if (preferenceItems.length > 0) {
        sections.push({
          type: "menu",
          data: {
            title: "For You",
            subtitle: "Menu items you'll love",
            icon: "sparkles",
            recommendations: preferenceItems,
          },
        });
      }
    }

    // 2. Stores matching preferences
    if (userId) {
      const preferenceSpots = await getPreferenceBasedSpots(userId, 6);
      if (preferenceSpots.length > 0) {
        sections.push({
          type: "spot",
          data: {
            title: "Recommended Spots",
            subtitle: "Stores matching your taste",
            icon: "restaurant",
            recommendations: preferenceSpots,
          },
        });
      }
    }

    // 3. Popular menu items
    const popularItems = await getPopularMenuItems(8);
    if (popularItems.length > 0) {
      sections.push({
        type: "menu",
        data: {
          title: "Popular Picks",
          subtitle: "Crowd favorites",
          icon: "flame",
          recommendations: popularItems,
        },
      });
    }

    // 4. Budget-Friendly menus
    const budgetItems = await getBudgetFriendlyMenuItems(8);
    if (budgetItems.length > 0) {
      sections.push({
        type: "menu",
        data: {
          title: "Budget-Friendly",
          subtitle: "Under ₱50",
          icon: "wallet",
          recommendations: budgetItems,
        },
      });
    }

    // 5. Discover random stores
    const randomSpots = await getRandomSpots(6);
    if (randomSpots.length > 0) {
      sections.push({
        type: "spot",
        data: {
          title: "Discover Stores",
          subtitle: "Explore new places",
          icon: "compass",
          recommendations: randomSpots,
        },
      });
    }

    // 6. Discover random menu items
    const randomItems = await getRandomMenuItems(8);
    if (randomItems.length > 0) {
      sections.push({
        type: "menu",
        data: {
          title: "Try Something New",
          subtitle: "Random picks for you",
          icon: "shuffle",
          recommendations: randomItems,
        },
      });
    }

    return sections;
  } catch (error) {
    logger.error(
      "[MenuRecommendations] Error getting all for you sections:",
      error,
    );
    return [];
  }
}
