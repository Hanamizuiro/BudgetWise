/**
 * Menu & Spot Recommendations Service
 *
 * Provides personalized recommendations for:
 * - MENU ITEMS based on user's food category preferences
 * - DINING SPOTS based on preferences and random discovery
 */

import { logger } from "@/utils/logger";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { MenuItem } from "./menuService";
import { isOnline } from "./networkDetector";
import { loadPreferences } from "./preferencesService";
import { DiningSpot } from "./restaurantService";
import { supabase } from "./supabase";

const RECOMMENDATION_QUERY_CACHE_TTL_MS = 45 * 1000;
const FOR_YOU_CACHE_KEY_PREFIX = "@budgetwise_cache_for_you_sections_";
const recommendationQueryCache = new Map<
  string,
  { timestamp: number; data: unknown }
>();

type CachedForYouSections = {
  sections: ForYouSection[];
  timestamp: number;
  version: string;
};

function getForYouCacheKey(userId?: string): string {
  return `${FOR_YOU_CACHE_KEY_PREFIX}${userId ?? "anonymous"}`;
}

async function readForYouSectionsCache(userId?: string): Promise<ForYouSection[]> {
  try {
    const raw = await AsyncStorage.getItem(getForYouCacheKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CachedForYouSections;
    if (!parsed || parsed.version !== "1.0.0" || !Array.isArray(parsed.sections)) {
      return [];
    }
    return parsed.sections;
  } catch (error) {
    logger.error("[MenuRecommendations] Failed to read For You cache:", error);
    return [];
  }
}

export async function getCachedForYouSections(
  userId?: string,
): Promise<ForYouSection[]> {
  return readForYouSectionsCache(userId);
}

async function writeForYouSectionsCache(
  userId: string | undefined,
  sections: ForYouSection[],
): Promise<void> {
  if (!sections.length) return;
  try {
    const payload: CachedForYouSections = {
      sections,
      timestamp: Date.now(),
      version: "1.0.0",
    };
    await AsyncStorage.setItem(getForYouCacheKey(userId), JSON.stringify(payload));
  } catch (error) {
    logger.error("[MenuRecommendations] Failed to write For You cache:", error);
  }
}

function getCachedQueryResult<T>(key: string): T | null {
  const cached = recommendationQueryCache.get(key);
  if (!cached) return null;
  if (Date.now() - cached.timestamp > RECOMMENDATION_QUERY_CACHE_TTL_MS) {
    recommendationQueryCache.delete(key);
    return null;
  }
  return cached.data as T;
}

function setCachedQueryResult<T>(key: string, data: T): void {
  recommendationQueryCache.set(key, {
    timestamp: Date.now(),
    data,
  });
}

// ============================================================================
// Types
// ============================================================================

export interface MenuRecommendation {
  item: MenuItem;
  spotName: string;
  spotId: string;
  spotImage?: string | null;
  reason?: string;
  score: number;
}

export interface SpotRecommendation {
  spot: DiningSpot;
  reason?: string;
  score: number;
}

/**
 * Generic Recommendation and RecommendationSection types for UI usage
 */
export type Recommendation = SpotRecommendation;
export type RecommendationSection = SpotRecommendationSection;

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
    sectionMatch?: boolean;
    priceMatch?: boolean;
    isPopular?: boolean;
  },
): number {
  let score = 50;

  if (factors.sectionMatch) score += 50; // High priority for section match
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
    spot_category?: string;
  })[]
> {
  const cached = getCachedQueryResult<
    (MenuItem & {
      spot_name: string;
      spot_id: string;
      spot_image?: string | null;
      spot_category?: string;
    })[]
  >("all_menu_items");
  if (cached) return cached;

  try {
    const { data, error } = await supabase
      .from("menu_items")
      .select(
        `
        *,
        dining_spots!inner (
          id,
          name,
          image_url,
          food_category
        ),
        menu_sections (
          name
        )
      `,
      )
      .eq("is_available", true)
      .limit(1000);

    if (error) {
      logger.error("[MenuRecommendations] Error fetching menu items:", error);
      return [];
    }

    const transformed = (data || []).map((item) => {
      // Supabase returns relations as objects if many-to-one, but check array just in case
      let sectionName = "";
      if (item.menu_sections) {
        if (Array.isArray(item.menu_sections)) {
          sectionName = (item.menu_sections[0] as any)?.name || "";
        } else {
          sectionName = (item.menu_sections as any)?.name || "";
        }
      }

      return {
        ...item,
        spot_name: (item.dining_spots as { name: string })?.name || "Unknown",
        spot_id: (item.dining_spots as { id: string })?.id || item.dining_spot_id,
        spot_image:
          (item.dining_spots as { image_url: string | null })?.image_url || null,
        spot_category: (item.dining_spots as { food_category: string })?.food_category || "",
        section_name: sectionName,
      };
    });
    setCachedQueryResult("all_menu_items", transformed);
    return transformed;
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
  limit: number = 8,
): Promise<MenuRecommendation[]> {
  try {
    const preferences = await loadPreferences(userId);
    if (preferences.length === 0) {
      return [];
    }

    const allItems = await fetchAllMenuItems();
    if (allItems.length === 0) return [];

    // Match items based on category preferences
    const itemMatches = allItems.map((item) => {
      const itemName = item.name?.toLowerCase() || "";
      const itemDesc = item.description?.toLowerCase() || "";
      const sectionName = (item as any).section_name || "";
      const spotCategory = (item as any).spot_category || "";
      
      const sectionMatch = categoryMatches(sectionName, preferences);
      const spotMatch = categoryMatches(spotCategory, preferences);

      const matched = sectionMatch.matches || spotMatch.matches;
      
      let matchedPreference = sectionMatch.matchedPreference || spotMatch.matchedPreference || "";
      let matchedField = sectionMatch.matches ? "Menu Section" : "Spot Category";

      return { item, matched, sectionMatch: sectionMatch.matches, matchedPreference, matchedField };
    });

    const filteredItems = itemMatches.filter((m) => m.matched);

    // Score and sort
    const recommendations = filteredItems.map(({ item, sectionMatch, matchedPreference, matchedField }) => ({
      item,
      spotName: (item as any).spot_name,
      spotId: (item as any).spot_id,
      spotImage: (item as any).spot_image,
      reason: matchedPreference ? `Matches your '${matchedPreference}' interest in ${matchedField}` : "",
      score: calculateMenuScore(item, {
        categoryMatch: true,
        sectionMatch,
        isPopular: item.is_popular,
      }),
    }));

    // Deduplicate by item ID
    const uniqueRecommendations = Array.from(
      new Map(recommendations.map((r) => [r.item.id, r])).values(),
    );

    return uniqueRecommendations
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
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
  const cacheKey = `budget_items_${limit}`;
  const cached = getCachedQueryResult<MenuRecommendation[]>(cacheKey);
  if (cached) return cached;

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

    const recommendations: MenuRecommendation[] = (data || []).map((item) => ({
      item,
      spotName: (item.dining_spots as { name: string })?.name || "Unknown",
      spotId: (item.dining_spots as { id: string })?.id || item.dining_spot_id,
      spotImage:
        (item.dining_spots as { image_url: string | null })?.image_url || null,
      reason: `₱${item.price} • Great value`,
      score: calculateMenuScore(item, { priceMatch: true }),
    }));

    // Deduplicate by item ID
    const uniqueMap = new Map<string, MenuRecommendation>();
    recommendations.forEach((r) => uniqueMap.set(r.item.id, r));
    const result = Array.from(uniqueMap.values());
    setCachedQueryResult(cacheKey, result);
    return result;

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
  const cacheKey = `popular_items_${limit}`;
  const cached = getCachedQueryResult<MenuRecommendation[]>(cacheKey);
  if (cached) return cached;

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

    const recommendations: MenuRecommendation[] = (data || []).map((item) => ({
      item,
      spotName: (item.dining_spots as { name: string })?.name || "Unknown",
      spotId: (item.dining_spots as { id: string })?.id || item.dining_spot_id,
      spotImage:
        (item.dining_spots as { image_url: string | null })?.image_url || null,
      reason: `Popular at ${(item.dining_spots as { name: string })?.name || "this spot"}`,
      score: calculateMenuScore(item, { isPopular: true }),
    }));

    // Deduplicate by item ID
    const uniqueMap = new Map<string, MenuRecommendation>();
    recommendations.forEach((r) => uniqueMap.set(r.item.id, r));
    const result = Array.from(uniqueMap.values());
    setCachedQueryResult(cacheKey, result);
    return result;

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
  const cacheKey = `random_items_${limit}`;
  const cached = getCachedQueryResult<MenuRecommendation[]>(cacheKey);
  if (cached) return cached;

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

    const recommendations: MenuRecommendation[] = randomItems.map((item) => ({
      item,
      spotName: (item.dining_spots as { name: string })?.name || "Unknown",
      spotId: (item.dining_spots as { id: string })?.id || item.dining_spot_id,
      spotImage:
        (item.dining_spots as { image_url: string | null })?.image_url || null,
      reason: `Try something new!`,
      score: 50,
    }));

    // Deduplicate by item ID
    const uniqueMap = new Map<string, MenuRecommendation>();
    recommendations.forEach((r) => uniqueMap.set(r.item.id, r));
    const result = Array.from(uniqueMap.values());
    setCachedQueryResult(cacheKey, result);
    return result;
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
 * Handles partial matches and common variations
 */
function categoryMatches(
  categoryToCheck: string,
  preferences: string[],
): { matches: boolean; matchedPreference?: string } {
  if (!categoryToCheck) return { matches: false };
  
  const categoryLower = categoryToCheck.toLowerCase();
  
  for (const pref of preferences) {
    const prefLower = pref.toLowerCase();
    
    // 1. Direct match or strict word boundary
    const regex = new RegExp(`\\b${prefLower}\\b`, 'i');
    if (regex.test(categoryToCheck)) {
      return { matches: true, matchedPreference: pref };
    }

    // 2. Partial inclusion (safer for things like "Rice Meals" matching "Rice")
    if (categoryLower.includes(prefLower)) {
       return { matches: true, matchedPreference: pref };
    }

    // 3. Reverse inclusion (e.g. "Coffee & Tea" matches "Coffee")
    if (prefLower.includes(categoryLower)) {
        return { matches: true, matchedPreference: pref };
    }
    
    // 4. Common variations / Synonyms
    if (prefLower === 'coffee' && (categoryLower.includes('drink') || categoryLower.includes('beverage') || categoryLower.includes('cafe'))) {
        return { matches: true, matchedPreference: pref };
    }
    if ((prefLower === 'drinks' || prefLower === 'beverages') && (categoryLower.includes('coffee') || categoryLower.includes('juice') || categoryLower.includes('shake'))) {
        return { matches: true, matchedPreference: pref };
    }
     if (prefLower === 'meals' && (categoryLower.includes('rice') || categoryLower.includes('chicken') || categoryLower.includes('pork') || categoryLower.includes('beef'))) {
        return { matches: true, matchedPreference: pref };
    }
  }

  return { matches: false };
}

/**
 * Check if a spot's food category matches any user preference
 * Uses strict matching: the food_category must contain or equal one of the preferences
 */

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
      return [];
    }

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
    const matchedSpots = (data || []).map((spot) => {
      const foodCategory = spot.food_category?.toLowerCase() || "";
      const spotName = spot.name?.toLowerCase() || "";
      
      let matchedPreference = "";
      let matchedField = "";

      const matched = preferences.some((pref) => {
        const prefLower = pref.toLowerCase();
        const regex = new RegExp(`\\b${prefLower}\\b`, 'i');

        // 1. Category Match (Primary for spots)
        if (regex.test(foodCategory)) {
          matchedPreference = pref;
          matchedField = "Category";
          return true;
        }

        // 2. Name Match (Secondary)
        if (regex.test(spotName)) {
           matchedPreference = pref;
           matchedField = "Store Name";
           return true; 
        }

        return false;
      });

      return { spot: spot as DiningSpot, matched, matchedPreference, matchedField };
    });

    const filteredSpots = matchedSpots.filter(m => m.matched);

    // Score and sort - include matched preference in reason
    const recommendations = filteredSpots.map(({ spot, matchedPreference, matchedField }) => ({
      spot,
      reason: matchedPreference ? `Matches your '${matchedPreference}' interest in ${matchedField}` : "",
      score: 70 + (spot.average_rating || 0) * 5,
    }));

    // Deduplicate by spot ID
    const uniqueRecommendations = Array.from(
      new Map(recommendations.map((r) => [r.spot.id, r])).values(),
    );

    return uniqueRecommendations.sort((a, b) => b.score - a.score).slice(0, limit);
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
  const cacheKey = `random_spots_${limit}`;
  const cached = getCachedQueryResult<SpotRecommendation[]>(cacheKey);
  if (cached) return cached;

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

    const result = randomSpots.map((spot) => ({
      spot: spot as DiningSpot,
      reason: `Discover something new`,
      score: 50,
    }));
    setCachedQueryResult(cacheKey, result);
    return result;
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
  if (!isOnline()) {
    const cachedSections = await readForYouSectionsCache(userId);
    if (cachedSections.length > 0) {
      logger.log("[MenuRecommendations] Offline - using cached For You sections");
      return cachedSections;
    }
  }

  const sections: ForYouSection[] = [];

  try {
    // Run independent queries in parallel to reduce first-load latency.
    const [
      preferenceItems,
      preferenceSpots,
      popularItems,
      budgetItems,
      randomItemsPool,
      randomSpotsPool,
    ] = await Promise.all([
      userId
        ? getPreferenceBasedMenuItems(userId, 50)
        : Promise.resolve([] as MenuRecommendation[]),
      userId
        ? getPreferenceBasedSpots(userId, 50)
        : Promise.resolve([] as SpotRecommendation[]),
      getPopularMenuItems(8),
      getBudgetFriendlyMenuItems(8),
      getRandomMenuItems(16),
      getRandomSpots(14),
    ]);

    const recommendedMenuFallback = randomItemsPool.slice(0, 9);
    const discoverMenuPool = randomItemsPool.slice(8, 16);
    const recommendedSpotsFallback = randomSpotsPool.slice(0, 7);
    const discoverSpotsPool = randomSpotsPool.slice(7, 14);

    // 1. "For You" menu items based on preferences
    if (userId) {
      const recommendations =
        preferenceItems.length > 0 ? preferenceItems : recommendedMenuFallback;
      if (recommendations.length > 0) {
        sections.push({
          type: "menu",
          data: {
            title: "Recommended Menu",
            subtitle: "Menu items you'll love",
            icon: "sparkles",
            recommendations,
          },
        });
      }
    }

    // 2. Stores matching preferences
    if (userId) {
      const recommendations =
        preferenceSpots.length > 0 ? preferenceSpots : recommendedSpotsFallback;
      if (recommendations.length > 0) {
        sections.push({
          type: "spot",
          data: {
            title: "Recommended Spots",
            subtitle: "Stores matching your taste",
            icon: "restaurant",
            recommendations,
          },
        });
      }
    }

    // 3. Popular menu items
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
    const randomSpots = discoverSpotsPool.length
      ? discoverSpotsPool
      : randomSpotsPool.slice(0, 7);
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
    const randomItems = discoverMenuPool.length
      ? discoverMenuPool
      : randomItemsPool.slice(0, 8);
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

    await writeForYouSectionsCache(userId, sections);
    return sections;
  } catch (error) {
    logger.error(
      "[MenuRecommendations] Error getting all for you sections:",
      error instanceof Error ? error.message : JSON.stringify(error) || error,
      { stack: error instanceof Error ? error.stack : undefined },
    );
    const cachedSections = await readForYouSectionsCache(userId);
    return cachedSections.length > 0 ? cachedSections : [];
  }
}
