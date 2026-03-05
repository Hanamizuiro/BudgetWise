/**
 * Menu & Spot Recommendations Service
 *
 * Provides personalized recommendations for:
 * - MENU ITEMS based on user's food category preferences
 * - DINING SPOTS based on preferences and random discovery
 */

import { logger } from "@/utils/logger";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { calculateDistance } from "./geoService";
import { MenuItem } from "./menuService";
import { locationStorage } from "./mmkvStorage";
import { isOnline } from "./networkDetector";
import {
  getPersonalizationSnapshot,
  PersonalizationSnapshot,
} from "./personalizationEventsService";
import { loadPreferences } from "./preferencesService";
import { DiningSpot } from "./restaurantService";
import { supabase } from "./supabase";

const RECOMMENDATION_QUERY_CACHE_TTL_MS = 45 * 1000;
const FOR_YOU_CACHE_KEY_PREFIX = "@budgetwise_cache_for_you_sections_";
const FOR_YOU_CACHE_VERSION = "1.2.0";
const FOR_YOU_CACHE_MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;
const BASE_SECTION_RECOMMENDATION_LIMIT = 12;
const recommendationQueryCache = new Map<
  string,
  { timestamp: number; data: unknown }
>();

type CachedForYouSections = {
  sections: ForYouSection[];
  timestamp: number;
  version: string;
  userScope: string;
};

function getForYouCacheKey(userId?: string): string {
  return `${FOR_YOU_CACHE_KEY_PREFIX}${userId ?? "anonymous"}`;
}

function getUserScope(userId?: string): string {
  return userId ?? "anonymous";
}

async function readForYouSectionsCache(
  userId?: string,
  options?: { allowStale?: boolean },
): Promise<ForYouSection[]> {
  try {
    const raw = await AsyncStorage.getItem(getForYouCacheKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CachedForYouSections;
    if (!parsed || !Array.isArray(parsed.sections)) {
      return [];
    }

    // Keep backward compatibility with older payloads while enforcing user scope.
    if (
      parsed.version !== "1.0.0" &&
      parsed.version !== FOR_YOU_CACHE_VERSION
    ) {
      return [];
    }

    const expectedScope = getUserScope(userId);
    const parsedScope = parsed.userScope ?? "anonymous";
    if (parsedScope !== expectedScope) {
      return [];
    }

    const isStale =
      Date.now() - (parsed.timestamp || 0) > FOR_YOU_CACHE_MAX_AGE_MS;
    if (isStale && options?.allowStale !== true) {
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
  return readForYouSectionsCache(userId, { allowStale: true });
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
      version: FOR_YOU_CACHE_VERSION,
      userScope: getUserScope(userId),
    };
    await AsyncStorage.setItem(
      getForYouCacheKey(userId),
      JSON.stringify(payload),
    );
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

type MenuItemWithPricing = MenuItem &
  Partial<{
    has_variants: boolean;
    base_price: number | null;
  }>;

export function getEffectiveMenuItemPrice(item: MenuItemWithPricing): number {
  const rawPrice = Number(item?.price ?? 0);
  const basePrice = Number(item?.base_price ?? 0);
  const hasVariants = Boolean(item?.has_variants);

  if (hasVariants && basePrice > 0) return basePrice;
  if (rawPrice > 0) return rawPrice;
  if (basePrice > 0) return basePrice;
  return 0;
}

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

function sanitizeMenuRecommendations(
  recommendations: MenuRecommendation[],
): MenuRecommendation[] {
  const byId = new Map<string, MenuRecommendation>();
  recommendations.forEach((recommendation) => {
    const itemId = recommendation.item?.id;
    if (!itemId || !recommendation.spotId) return;
    if (recommendation.item?.is_available === false) return;
    byId.set(itemId, recommendation);
  });
  return Array.from(byId.values());
}

function sanitizeSpotRecommendations(
  recommendations: SpotRecommendation[],
): SpotRecommendation[] {
  const byId = new Map<string, SpotRecommendation>();
  recommendations.forEach((recommendation) => {
    const spotId = recommendation.spot?.id;
    if (!spotId) return;
    if (recommendation.spot?.is_visible === false) return;
    byId.set(spotId, recommendation);
  });
  return Array.from(byId.values());
}

function normalizeForYouSections(sections: ForYouSection[]): ForYouSection[] {
  const seenMenuItemIds = new Set<string>();
  const seenSpotIds = new Set<string>();
  const normalized: ForYouSection[] = [];

  for (const section of sections) {
    if (section.type === "menu") {
      const sanitized = sanitizeMenuRecommendations(
        section.data.recommendations,
      );
      const dedupedAcrossSections = sanitized.filter((recommendation) => {
        const itemId = recommendation.item.id;
        if (seenMenuItemIds.has(itemId)) return false;
        seenMenuItemIds.add(itemId);
        return true;
      });
      if (dedupedAcrossSections.length === 0) continue;

      normalized.push({
        ...section,
        data: {
          ...section.data,
          recommendations: dedupedAcrossSections.slice(
            0,
            BASE_SECTION_RECOMMENDATION_LIMIT,
          ),
        },
      });
      continue;
    }

    const sanitized = sanitizeSpotRecommendations(section.data.recommendations);
    const dedupedAcrossSections = sanitized.filter((recommendation) => {
      const spotId = recommendation.spot.id;
      if (seenSpotIds.has(spotId)) return false;
      seenSpotIds.add(spotId);
      return true;
    });
    if (dedupedAcrossSections.length === 0) continue;

    normalized.push({
      ...section,
      data: {
        ...section.data,
        recommendations: dedupedAcrossSections.slice(
          0,
          BASE_SECTION_RECOMMENDATION_LIMIT,
        ),
      },
    });
  }

  return normalized;
}

type UserLocation = { latitude: number; longitude: number };

function getLastKnownUserLocation(): UserLocation | undefined {
  try {
    const lastLocation = locationStorage.getLastLocation();
    if (!lastLocation) return undefined;
    const { latitude, longitude } = lastLocation;
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude))
      return undefined;
    return { latitude, longitude };
  } catch {
    return undefined;
  }
}

function extractMenuCategory(
  recommendation: MenuRecommendation,
): string | undefined {
  const category =
    (recommendation.item as Partial<{ category: string | null }>)?.category ||
    (recommendation.item as Partial<{ section_name: string | null }>)
      ?.section_name ||
    undefined;
  return category ? category.toLowerCase() : undefined;
}

function extractSpotCategory(
  recommendation: SpotRecommendation,
): string | undefined {
  return recommendation.spot.food_category?.toLowerCase() || undefined;
}

function getMenuPersonalizationBoost(
  recommendation: MenuRecommendation,
  snapshot: PersonalizationSnapshot | null,
): number {
  if (!snapshot) return 0;
  const menuScore = snapshot.menuItemScores[recommendation.item.id] || 0;
  const spotScore = snapshot.spotScores[recommendation.spotId] || 0;
  const categoryScore = extractMenuCategory(recommendation)
    ? snapshot.categoryScores[extractMenuCategory(recommendation) as string] ||
      0
    : 0;
  return menuScore * 3 + spotScore * 1.2 + categoryScore;
}

function getSpotPersonalizationBoost(
  recommendation: SpotRecommendation,
  snapshot: PersonalizationSnapshot | null,
): number {
  if (!snapshot) return 0;
  const spotScore = snapshot.spotScores[recommendation.spot.id] || 0;
  const categoryScore = extractSpotCategory(recommendation)
    ? snapshot.categoryScores[extractSpotCategory(recommendation) as string] ||
      0
    : 0;
  return spotScore * 2.5 + categoryScore;
}

function mergeMenuCandidates(
  candidates: MenuRecommendation[],
  snapshot: PersonalizationSnapshot | null,
): MenuRecommendation[] {
  const byItemId = new Map<string, MenuRecommendation>();
  for (const candidate of candidates) {
    if (!candidate?.item?.id) continue;
    const boostedScore =
      (candidate.score || 0) + getMenuPersonalizationBoost(candidate, snapshot);
    const next: MenuRecommendation = {
      ...candidate,
      score: boostedScore,
    };
    const existing = byItemId.get(candidate.item.id);
    if (!existing || next.score > existing.score) {
      byItemId.set(candidate.item.id, next);
    }
  }
  return Array.from(byItemId.values()).sort((a, b) => b.score - a.score);
}

function mergeSpotCandidates(
  candidates: SpotRecommendation[],
  snapshot: PersonalizationSnapshot | null,
): SpotRecommendation[] {
  const bySpotId = new Map<string, SpotRecommendation>();
  for (const candidate of candidates) {
    if (!candidate?.spot?.id) continue;
    const boostedScore =
      (candidate.score || 0) + getSpotPersonalizationBoost(candidate, snapshot);
    const next: SpotRecommendation = {
      ...candidate,
      score: boostedScore,
    };
    const existing = bySpotId.get(candidate.spot.id);
    if (!existing || next.score > existing.score) {
      bySpotId.set(candidate.spot.id, next);
    }
  }
  return Array.from(bySpotId.values()).sort((a, b) => b.score - a.score);
}

function applyMenuDiversity(
  candidates: MenuRecommendation[],
  limit: number,
): MenuRecommendation[] {
  const selected: MenuRecommendation[] = [];
  const deferred: MenuRecommendation[] = [];
  let lastSpotId: string | null = null;
  let spotStreak = 0;
  let lastCategory: string | null = null;
  let categoryStreak = 0;

  for (const recommendation of candidates) {
    const spotId = recommendation.spotId || "";
    const category = extractMenuCategory(recommendation) || "uncategorized";
    const nextSpotStreak = spotId === lastSpotId ? spotStreak + 1 : 1;
    const nextCategoryStreak =
      category === lastCategory ? categoryStreak + 1 : 1;
    const exceedsStreakLimit = nextSpotStreak > 2 || nextCategoryStreak > 3;

    if (exceedsStreakLimit) {
      deferred.push(recommendation);
      continue;
    }

    selected.push(recommendation);
    lastSpotId = spotId;
    spotStreak = nextSpotStreak;
    lastCategory = category;
    categoryStreak = nextCategoryStreak;
    if (selected.length >= limit) break;
  }

  for (const recommendation of deferred) {
    if (selected.length >= limit) break;
    if (selected.some((entry) => entry.item.id === recommendation.item.id))
      continue;
    selected.push(recommendation);
  }

  return selected.slice(0, limit);
}

function applySpotDiversity(
  candidates: SpotRecommendation[],
  limit: number,
): SpotRecommendation[] {
  const selected: SpotRecommendation[] = [];
  const deferred: SpotRecommendation[] = [];
  let lastCategory: string | null = null;
  let categoryStreak = 0;

  for (const recommendation of candidates) {
    const category = extractSpotCategory(recommendation) || "uncategorized";
    const nextCategoryStreak =
      category === lastCategory ? categoryStreak + 1 : 1;
    if (nextCategoryStreak > 2) {
      deferred.push(recommendation);
      continue;
    }

    selected.push(recommendation);
    lastCategory = category;
    categoryStreak = nextCategoryStreak;
    if (selected.length >= limit) break;
  }

  for (const recommendation of deferred) {
    if (selected.length >= limit) break;
    if (selected.some((entry) => entry.spot.id === recommendation.spot.id))
      continue;
    selected.push(recommendation);
  }

  return selected.slice(0, limit);
}

function addMenuExplorationSlots(
  base: MenuRecommendation[],
  explorationPool: MenuRecommendation[],
  slots: number,
): MenuRecommendation[] {
  if (slots <= 0 || explorationPool.length === 0) return base;
  const selected = [...base];
  const usedIds = new Set(selected.map((item) => item.item.id));
  for (const candidate of shuffleArray(explorationPool)) {
    if (selected.length >= base.length + slots) break;
    if (usedIds.has(candidate.item.id)) continue;
    selected.push({
      ...candidate,
      reason: candidate.reason || "Exploration pick",
    });
    usedIds.add(candidate.item.id);
  }
  return selected;
}

function addSpotExplorationSlots(
  base: SpotRecommendation[],
  explorationPool: SpotRecommendation[],
  slots: number,
): SpotRecommendation[] {
  if (slots <= 0 || explorationPool.length === 0) return base;
  const selected = [...base];
  const usedIds = new Set(selected.map((item) => item.spot.id));
  for (const candidate of shuffleArray(explorationPool)) {
    if (selected.length >= base.length + slots) break;
    if (usedIds.has(candidate.spot.id)) continue;
    selected.push({
      ...candidate,
      reason: candidate.reason || "Exploration pick",
    });
    usedIds.add(candidate.spot.id);
  }
  return selected;
}

function formatDistanceReason(distanceKm: number): string {
  if (distanceKm < 1) {
    return `${Math.max(1, Math.round(distanceKm * 1000))}m away`;
  }
  return `${distanceKm.toFixed(1)}km away`;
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
    section_name?: string;
  })[]
> {
  const cached = getCachedQueryResult<
    (MenuItem & {
      spot_name: string;
      spot_id: string;
      spot_image?: string | null;
      spot_category?: string;
      section_name?: string;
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
      .eq("dining_spots.is_visible", true)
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
          sectionName =
            (item.menu_sections[0] as { name?: string } | undefined)?.name ||
            "";
        } else {
          sectionName =
            (item.menu_sections as { name?: string })?.name || "";
        }
      }

      return {
        ...item,
        spot_name: (item.dining_spots as { name: string })?.name || "Unknown",
        spot_id:
          (item.dining_spots as { id: string })?.id || item.dining_spot_id,
        spot_image:
          (item.dining_spots as { image_url: string | null })?.image_url ||
          null,
        spot_category:
          (item.dining_spots as { food_category: string })?.food_category || "",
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
      const _itemName = item.name?.toLowerCase() || "";
      const _itemDesc = item.description?.toLowerCase() || "";
      const sectionName = item.section_name || "";
      const spotCategory = item.spot_category || "";

      const sectionMatch = categoryMatches(sectionName, preferences);
      const spotMatch = categoryMatches(spotCategory, preferences);

      const matched = sectionMatch.matches || spotMatch.matches;

      const matchedPreference =
        sectionMatch.matchedPreference || spotMatch.matchedPreference || "";
      const matchedField = sectionMatch.matches
        ? "Menu Section"
        : "Spot Category";

      return {
        item,
        matched,
        sectionMatch: sectionMatch.matches,
        matchedPreference,
        matchedField,
      };
    });

    const filteredItems = itemMatches.filter((m) => m.matched);

    // Score and sort
    const recommendations = filteredItems.map(
      ({ item, sectionMatch, matchedPreference, matchedField }) => ({
        item,
        spotName: item.spot_name,
        spotId: item.spot_id,
        spotImage: item.spot_image,
        reason: matchedPreference
          ? `${matchedPreference} • ${matchedField}`
          : "",
        score: calculateMenuScore(item, {
          categoryMatch: true,
          sectionMatch,
          isPopular: item.is_popular,
        }),
      }),
    );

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
      .eq("dining_spots.is_visible", true)
      .limit(Math.max(limit * 5, 100));

    if (error) {
      logger.error("[MenuRecommendations] Error fetching budget items:", error);
      return [];
    }

    const recommendations: MenuRecommendation[] = (data || [])
      .map((item) => {
        const effectivePrice = getEffectiveMenuItemPrice(
          item as MenuItemWithPricing,
        );
        return {
          item,
          spotName: (item.dining_spots as { name: string })?.name || "Unknown",
          spotId:
            (item.dining_spots as { id: string })?.id || item.dining_spot_id,
          spotImage:
            (item.dining_spots as { image_url: string | null })?.image_url ||
            null,
          reason:
            effectivePrice > 0
              ? `₱${effectivePrice} • Great value`
              : "Great value",
          score:
            calculateMenuScore(item, { priceMatch: true }) +
            (effectivePrice > 0 ? Math.max(0, 50 - effectivePrice) : 0),
        } satisfies MenuRecommendation;
      })
      .filter((recommendation) => {
        const effectivePrice = getEffectiveMenuItemPrice(
          recommendation.item as MenuItemWithPricing,
        );
        return effectivePrice > 0 && effectivePrice <= 50;
      })
      .sort(
        (a, b) =>
          getEffectiveMenuItemPrice(a.item as MenuItemWithPricing) -
          getEffectiveMenuItemPrice(b.item as MenuItemWithPricing),
      )
      .slice(0, limit);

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
      .eq("dining_spots.is_visible", true)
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
      .eq("dining_spots.is_visible", true)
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
    const regex = new RegExp(`\\b${prefLower}\\b`, "i");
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
    if (
      prefLower === "coffee" &&
      (categoryLower.includes("drink") ||
        categoryLower.includes("beverage") ||
        categoryLower.includes("cafe"))
    ) {
      return { matches: true, matchedPreference: pref };
    }
    if (
      (prefLower === "drinks" || prefLower === "beverages") &&
      (categoryLower.includes("coffee") ||
        categoryLower.includes("juice") ||
        categoryLower.includes("shake"))
    ) {
      return { matches: true, matchedPreference: pref };
    }
    if (
      prefLower === "meals" &&
      (categoryLower.includes("rice") ||
        categoryLower.includes("chicken") ||
        categoryLower.includes("pork") ||
        categoryLower.includes("beef"))
    ) {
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
        const regex = new RegExp(`\\b${prefLower}\\b`, "i");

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

      return {
        spot: spot as DiningSpot,
        matched,
        matchedPreference,
        matchedField,
      };
    });

    const filteredSpots = matchedSpots.filter((m) => m.matched);

    // Score and sort - include matched preference in reason
    const recommendations = filteredSpots.map(
      ({ spot, matchedPreference, matchedField }) => {
        const rating = spot.average_rating || 0;
        const reviewBoost = Math.min(18, (spot.total_reviews || 0) * 0.35);
        return {
          spot,
          reason: matchedPreference
            ? `${matchedPreference} • ${matchedField}`
            : "",
          score: 70 + rating * 8 + reviewBoost,
        };
      },
    );

    // Deduplicate by spot ID
    const uniqueRecommendations = Array.from(
      new Map(recommendations.map((r) => [r.spot.id, r])).values(),
    );

    return uniqueRecommendations
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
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
    const cachedSections = await readForYouSectionsCache(userId, {
      allowStale: true,
    });
    if (cachedSections.length > 0) {
      logger.log(
        "[MenuRecommendations] Offline - using cached For You sections",
      );
      return cachedSections;
    }
  }

  const sections: ForYouSection[] = [];

  try {
    const userLocation = getLastKnownUserLocation();
    const personalizationSnapshot = userId
      ? await getPersonalizationSnapshot(userId)
      : null;

    // Run independent queries in parallel to reduce first-load latency.
    const [
      preferenceItems,
      preferenceSpots,
      popularItems,
      budgetItems,
      randomItemsPool,
      randomSpotsPool,
      visibleSpots,
    ] = await Promise.all([
      userId
        ? getPreferenceBasedMenuItems(userId, 50)
        : Promise.resolve([] as MenuRecommendation[]),
      userId
        ? getPreferenceBasedSpots(userId, 50)
        : Promise.resolve([] as SpotRecommendation[]),
      getPopularMenuItems(20),
      getBudgetFriendlyMenuItems(20),
      getRandomMenuItems(30),
      getRandomSpots(30),
      fetchVisibleSpots(180),
    ]);

    const mergedBestMatchPool = mergeMenuCandidates(
      [...preferenceItems, ...popularItems, ...randomItemsPool.slice(0, 18)],
      personalizationSnapshot,
    );
    const bestMatchBase = applyMenuDiversity(mergedBestMatchPool, 10);
    const bestMatchRecommendations = applyMenuDiversity(
      addMenuExplorationSlots(bestMatchBase, randomItemsPool, 2),
      12,
    );

    const budgetCandidates = mergeMenuCandidates(
      [
        ...budgetItems,
        ...preferenceItems.filter(
          (entry) =>
            getEffectiveMenuItemPrice(entry.item as MenuItemWithPricing) > 0 &&
            getEffectiveMenuItemPrice(entry.item as MenuItemWithPricing) <= 80,
        ),
        ...randomItemsPool.filter(
          (entry) =>
            getEffectiveMenuItemPrice(entry.item as MenuItemWithPricing) > 0 &&
            getEffectiveMenuItemPrice(entry.item as MenuItemWithPricing) <= 80,
        ),
      ],
      personalizationSnapshot,
    );
    const budgetRecommendations = applyMenuDiversity(
      addMenuExplorationSlots(
        applyMenuDiversity(budgetCandidates, 11),
        budgetItems,
        1,
      ),
      12,
    );

    const quickPickupFromDistance = userLocation
      ? (visibleSpots
          .map((spot) => {
            const hasCoords =
              Number.isFinite(spot.latitude) && Number.isFinite(spot.longitude);
            if (!hasCoords) return null;
            const distanceKm = calculateDistance(
              userLocation.latitude,
              userLocation.longitude,
              Number(spot.latitude),
              Number(spot.longitude),
            );
            if (!Number.isFinite(distanceKm) || distanceKm > 3.5) return null;

            const rating = spot.average_rating || 0;
            const score =
              Math.max(0, 140 - distanceKm * 22) +
              rating * 8 +
              Math.min(15, (spot.total_reviews || 0) * 0.3);

            return {
              spot,
              reason: `Quick pickup • ${formatDistanceReason(distanceKm)}`,
              score,
            } satisfies SpotRecommendation;
          })
          .filter(Boolean) as SpotRecommendation[])
      : [];

    const quickPickupCandidates = mergeSpotCandidates(
      quickPickupFromDistance.length > 0
        ? [...quickPickupFromDistance, ...preferenceSpots.slice(0, 18)]
        : [...preferenceSpots, ...randomSpotsPool],
      personalizationSnapshot,
    );
    const quickPickupRecommendations = applySpotDiversity(
      addSpotExplorationSlots(
        applySpotDiversity(quickPickupCandidates, 9),
        randomSpotsPool,
        1,
      ),
      10,
    );

    const nowMs = Date.now();
    const newNearCandidates = visibleSpots
      .map((spot) => {
        const createdAtMs = Date.parse(spot.created_at || "");
        if (!Number.isFinite(createdAtMs)) return null;

        const ageDays = Math.max(
          0,
          (nowMs - createdAtMs) / (24 * 60 * 60 * 1000),
        );
        if (ageDays > 45) return null;

        const hasCoords =
          userLocation &&
          Number.isFinite(spot.latitude) &&
          Number.isFinite(spot.longitude);
        const distanceKm = hasCoords
          ? calculateDistance(
              userLocation.latitude,
              userLocation.longitude,
              Number(spot.latitude),
              Number(spot.longitude),
            )
          : null;

        if (distanceKm !== null && distanceKm > 4.5) {
          return null;
        }

        const freshnessScore = Math.max(0, 120 - ageDays * 2.2);
        const distanceScore =
          distanceKm === null ? 0 : Math.max(0, 35 - distanceKm * 9);
        const ratingScore = (spot.average_rating || 0) * 6;
        const score =
          freshnessScore +
          distanceScore +
          ratingScore +
          Math.min(10, (spot.total_reviews || 0) * 0.25);

        const reason =
          distanceKm === null
            ? ageDays <= 7
              ? "New this week"
              : "Recently added"
            : `New nearby • ${formatDistanceReason(distanceKm)}`;

        return {
          spot,
          reason,
          score,
        } satisfies SpotRecommendation;
      })
      .filter(Boolean)
      .map((entry) => entry as SpotRecommendation)
      .sort((a, b) => b.score - a.score);

    const newNearPool =
      newNearCandidates.length > 0
        ? newNearCandidates
        : randomSpotsPool.slice(0, 20);
    const newNearRecommendations = applySpotDiversity(
      addSpotExplorationSlots(
        applySpotDiversity(
          mergeSpotCandidates(newNearPool, personalizationSnapshot),
          9,
        ),
        randomSpotsPool,
        1,
      ),
      10,
    );

    if (bestMatchRecommendations.length > 0) {
      sections.push({
        type: "menu",
        data: {
          title: "Best Match",
          subtitle: "Personalized from views, saves, and orders",
          icon: "sparkles",
          recommendations: bestMatchRecommendations,
        },
      });
    }

    if (quickPickupRecommendations.length > 0) {
      sections.push({
        type: "spot",
        data: {
          title: "Quick Pickup",
          subtitle: "Closest high-signal pickup options",
          icon: "location",
          recommendations: quickPickupRecommendations,
        },
      });
    }

    if (budgetRecommendations.length > 0) {
      sections.push({
        type: "menu",
        data: {
          title: "Budget Picks",
          subtitle: "Value-first choices tuned to your taste",
          icon: "wallet",
          recommendations: budgetRecommendations,
        },
      });
    }

    if (newNearRecommendations.length > 0) {
      sections.push({
        type: "spot",
        data: {
          title: "New Stalls",
          subtitle: "Fresh spots with controlled exploration",
          icon: "compass",
          recommendations: newNearRecommendations,
        },
      });
    }

    const normalizedSections = normalizeForYouSections(sections);
    if (normalizedSections.length > 0) {
      await writeForYouSectionsCache(userId, normalizedSections);
      return normalizedSections;
    }

    // Fall back to previously persisted sections if this run produced nothing usable.
    const cachedSections = await readForYouSectionsCache(userId, {
      allowStale: true,
    });
    return cachedSections.length > 0 ? cachedSections : [];
  } catch (error) {
    logger.error(
      "[MenuRecommendations] Error getting all for you sections:",
      error instanceof Error ? error.message : JSON.stringify(error) || error,
      { stack: error instanceof Error ? error.stack : undefined },
    );
    const cachedSections = await readForYouSectionsCache(userId, {
      allowStale: true,
    });
    return cachedSections.length > 0 ? cachedSections : [];
  }
}

async function fetchVisibleSpots(limit: number = 150): Promise<DiningSpot[]> {
  const cacheKey = `visible_spots_${limit}`;
  const cached = getCachedQueryResult<DiningSpot[]>(cacheKey);
  if (cached) return cached;

  try {
    const { data, error } = await supabase
      .from("dining_spots")
      .select("*")
      .eq("is_visible", true)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error) {
      logger.error(
        "[MenuRecommendations] Error fetching visible spots:",
        error,
      );
      return [];
    }

    const spots = (data || []) as DiningSpot[];
    setCachedQueryResult(cacheKey, spots);
    return spots;
  } catch (error) {
    logger.error(
      "[MenuRecommendations] Exception fetching visible spots:",
      error,
    );
    return [];
  }
}
