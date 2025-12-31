/**
 * Nutrition Service
 * Fetches nutrition data from API-Ninjas Nutrition API with portion size support
 * Caches results to minimize API calls
 * 
 * Features:
 * - API-Ninjas nutrition integration (migrated from CalorieNinjas in 2025)
 * - Portion size handling (grams, cups, servings)
 * - Local caching to prevent duplicate API calls
 * - Comprehensive Filipino food mappings (60+ dishes)
 * - Fallback estimation for unknown foods
 * 
 * @see https://api-ninjas.com/api/nutrition
 */

import { logger } from '@/utils/logger';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { isOnline } from './networkDetector';

// ============================================================================
// Types
// ============================================================================

export interface NutritionData {
    name: string;
    serving_size_g: number;
    calories: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
    fiber_g: number;
    sugar_g: number;
    sodium_mg: number;
    saturated_fat_g: number;
    cholesterol_mg: number;
}

export interface NutritionAPIResponse {
    items: {
        name: string;
        serving_size_g: number;
        calories: number;
        protein_g: number;
        carbohydrates_total_g: number;
        fat_total_g: number;
        fat_saturated_g: number;
        fiber_g: number;
        sugar_g: number;
        sodium_mg: number;
        potassium_mg: number;
        cholesterol_mg: number;
    }[];
}

export interface PortionSizePreset {
    id: string;
    name: string;
    size_grams: number;
    size_text: string;
    category: string;
    display_order: number;
}

export interface FetchNutritionOptions {
    portionSize?: string;       // e.g., "150g", "1 cup", "1 serving"
    portionGrams?: number;      // e.g., 150, 200, 350
    useCache?: boolean;         // Default: true
}

// ============================================================================
// Configuration
// ============================================================================

// API-Ninjas Nutrition API (migrated from CalorieNinjas in 2025)
const API_NINJAS_NUTRITION_URL = 'https://api.api-ninjas.com/v1/nutrition';

// Get API key from environment variables
// Supports both new API-Ninjas keys and legacy CalorieNinjas keys for backward compatibility
const getAPIKey = (): string | null => {
    // Try expo-constants first (for .env files)
    const apiKey = Constants.expoConfig?.extra?.apiNinjasApiKey
        || process.env.EXPO_PUBLIC_API_NINJAS_API_KEY
        // Legacy CalorieNinjas keys (backward compatibility)
        || Constants.expoConfig?.extra?.calorieNinjasApiKey 
        || process.env.EXPO_PUBLIC_CALORIE_NINJAS_API_KEY
        || null;
    
    return apiKey;
};

// Cache key prefix
const NUTRITION_CACHE_PREFIX = '@nutrition_cache_';
const CACHE_EXPIRATION_MS = 30 * 24 * 60 * 60 * 1000; // 30 days (data rarely changes)

// ============================================================================
// Filipino Food Mappings
// Maps Filipino dish names to ingredient-based queries for better API results
// ============================================================================

const FILIPINO_FOOD_MAPPINGS: Record<string, string> = {
    // ========================================================================
    // Rice Dishes / Ulam
    // ========================================================================
    'adobo': '150g chicken adobo with sauce',
    'chicken adobo': '150g chicken adobo with sauce',
    'pork adobo': '150g pork adobo with sauce',
    'adobong manok': '150g chicken adobo with sauce',
    'adobong baboy': '150g pork adobo with sauce',
    'sinigang': '300g pork sinigang soup with vegetables',
    'sinigang na baboy': '300g pork sinigang soup with vegetables',
    'sinigang na hipon': '250g shrimp sinigang soup',
    'sinigang na bangus': '300g milkfish sinigang soup',
    'sinigang na salmon': '300g salmon sinigang soup',
    'kare-kare': '200g oxtail kare-kare with peanut sauce',
    'kare kare': '200g oxtail kare-kare with peanut sauce',
    'kaldereta': '200g beef kaldereta stew',
    'beef kaldereta': '200g beef kaldereta stew',
    'menudo': '200g pork menudo with liver',
    'mechado': '200g beef mechado stew',
    'afritada': '200g chicken afritada',
    'chicken afritada': '200g chicken afritada',
    'tinola': '300g chicken tinola soup',
    'tinolang manok': '300g chicken tinola soup',
    'nilaga': '300g beef nilaga soup',
    'nilagang baka': '300g beef nilaga soup',
    'nilagang baboy': '300g pork nilaga soup',
    'bulalo': '400g beef bulalo soup with bone marrow',
    'sisig': '150g pork sisig',
    'sizzling sisig': '150g pork sisig',
    'lechon kawali': '150g crispy pork belly',
    'lechon': '150g roasted pork',
    'lechon baboy': '150g roasted pork',
    'crispy pata': '200g crispy pork leg',
    'bicol express': '150g pork bicol express with coconut milk',
    'laing': '150g taro leaves in coconut milk',
    'pinakbet': '200g mixed vegetable pinakbet',
    'pakbet': '200g mixed vegetable pinakbet',
    'dinuguan': '200g pork blood stew',
    'longganisa': '100g filipino sausage',
    'longanisa': '100g filipino sausage',
    'tocino': '100g sweet cured pork',
    'tapa': '100g beef tapa',
    'tapsilog': '300g beef tapa with garlic rice and egg',
    'tosilog': '300g sweet pork with garlic rice and egg',
    'longsilog': '300g sausage with garlic rice and egg',
    'bangsilog': '300g milkfish with garlic rice and egg',
    'cornsilog': '300g corned beef with garlic rice and egg',
    'hotsilog': '300g hotdog with garlic rice and egg',
    'bangus': '150g milkfish',
    'bangus belly': '150g milkfish belly',
    'inihaw na bangus': '150g grilled milkfish',
    'tilapia': '150g tilapia fish',
    'inihaw na baboy': '150g grilled pork',
    'inihaw na manok': '150g grilled chicken',
    'inihaw na liempo': '150g grilled pork belly',
    'bbq': '100g pork bbq skewer',
    'pork bbq': '100g pork bbq skewer',
    'chicken bbq': '150g chicken bbq',
    'isaw': '100g grilled chicken intestine',
    'betamax': '80g grilled chicken blood',
    'adidas': '80g grilled chicken feet',
    'helmet': '80g grilled chicken head',
    'walkman': '80g grilled pig ears',
    
    // ========================================================================
    // Porridge / Lugaw / Congee
    // ========================================================================
    'lugaw': '300g plain rice porridge',
    'arroz caldo': '350g chicken rice porridge with ginger',
    'goto': '350g beef tripe rice porridge',
    'champorado': '250g chocolate rice porridge',
    
    // ========================================================================
    // Noodles / Pancit
    // ========================================================================
    'pancit canton': '250g pancit canton noodles',
    'pancit bihon': '250g rice noodles stir fry',
    'pancit palabok': '300g rice noodles with shrimp sauce',
    'palabok': '300g rice noodles with shrimp sauce',
    'lomi': '350g lomi noodle soup',
    'batchoy': '350g batchoy noodle soup',
    'la paz batchoy': '350g batchoy noodle soup with pork',
    'mami': '350g chicken noodle soup',
    'beef mami': '350g beef noodle soup',
    'sotanghon': '250g glass noodles',
    'sotanghon soup': '300g glass noodle soup',
    'pancit guisado': '250g stir fried noodles',
    'pancit malabon': '300g rice noodles with seafood sauce',
    'pancit lucban': '250g pancit lucban noodles',
    'spaghetti': '300g filipino sweet spaghetti',
    'filipino spaghetti': '300g filipino sweet spaghetti',
    
    // ========================================================================
    // Rice Variations
    // ========================================================================
    'sinangag': '150g garlic fried rice',
    'garlic rice': '150g garlic fried rice',
    'java rice': '150g java rice',
    'plain rice': '150g steamed white rice',
    'steamed rice': '150g steamed white rice',
    'fried rice': '200g fried rice',
    'yang chow': '200g yang chow fried rice',
    'yang chow fried rice': '200g yang chow fried rice',
    
    // ========================================================================
    // Street Food / Tusok-tusok
    // ========================================================================
    'fish ball': '100g fish balls with sauce',
    'fishball': '100g fish balls with sauce',
    'kikiam': '80g kikiam',
    'squid ball': '100g squid balls',
    'squidball': '100g squid balls',
    'chicken ball': '100g chicken balls',
    'kwek kwek': '100g deep fried quail eggs',
    'kwek-kwek': '100g deep fried quail eggs',
    'tokneneng': '120g deep fried eggs',
    'banana cue': '100g caramelized banana',
    'banana-cue': '100g caramelized banana',
    'turon': '80g banana spring roll',
    'taho': '250ml taho with sago',
    'balut': '70g balut duck egg',
    'penoy': '70g unfertilized duck egg',
    'chicharon': '50g pork cracklings',
    'chicharron': '50g pork cracklings',
    'chicharon bulaklak': '50g fried pork mesentery',
    
    // ========================================================================
    // Pastries / Bread / Tinapay
    // ========================================================================
    'pandesal': '50g pandesal bread roll',
    'pan de sal': '50g pandesal bread roll',
    'ensaymada': '80g ensaymada sweet bread',
    'hopia': '50g hopia mung bean pastry',
    'empanada': '100g meat empanada',
    'spanish bread': '60g spanish bread with filling',
    'monay': '60g monay bread',
    'ube pandesal': '60g ube pandesal',
    'cheese bread': '60g cheese bread',
    
    // ========================================================================
    // Desserts / Kakanin
    // ========================================================================
    'halo-halo': '350g halo halo shaved ice dessert',
    'halo halo': '350g halo halo shaved ice dessert',
    'leche flan': '100g leche flan custard',
    'bibingka': '100g rice cake',
    'puto': '80g steamed rice cake',
    'puto cheese': '80g steamed rice cake with cheese',
    'kutsinta': '80g brown rice cake',
    'sapin-sapin': '100g layered rice cake',
    'sapin sapin': '100g layered rice cake',
    'buko pandan': '150g coconut pandan dessert',
    'mais con yelo': '300g corn shaved ice',
    'mais con hielo': '300g corn shaved ice',
    'ube halaya': '100g purple yam jam',
    'ginataan': '200g coconut milk dessert with root crops',
    'ginataang bilo-bilo': '250g coconut milk dessert with rice balls',
    'ginataang halo-halo': '250g coconut milk dessert assorted',
    'biko': '100g sticky rice cake',
    'suman': '100g sticky rice in banana leaf',
    'kalamay': '80g sticky rice delicacy',
    'banana con yelo': '250g banana shaved ice',
    'buko salad': '200g young coconut salad',
    'fruit salad': '200g fruit cocktail salad with cream',
    'maja blanca': '100g coconut milk pudding',
    'cassava cake': '100g cassava cake',
    'ube cake': '100g ube cake slice',
    'sans rival': '100g sans rival cake slice',
    'brazo de mercedes': '80g brazo de mercedes',
    'yema': '30g yema candy',
    'pastillas': '30g pastillas milk candy',
    
    // ========================================================================
    // Drinks / Inumin
    // ========================================================================
    'sago\'t gulaman': '350ml sago gulaman drink',
    'sago gulaman': '350ml sago gulaman drink',
    'buko juice': '300ml coconut water',
    'buko shake': '350ml coconut shake',
    'calamansi juice': '250ml calamansi juice',
    'sago at gulaman': '350ml sago gulaman drink',
    'melon juice': '300ml melon juice',
    'mango shake': '350ml mango shake',
    'ube shake': '350ml ube milkshake',
    'halo halo shake': '400ml halo halo shake',
    'kapeng barako': '250ml barako coffee',
    'salabat': '250ml ginger tea',
    'tsokolate': '250ml hot chocolate tablea',
    
    // ========================================================================
    // Fast Food / Common Items
    // ========================================================================
    'jolly spaghetti': '300g jollibee spaghetti',
    'chickenjoy': '200g fried chicken',
    'palabok fiesta': '350g palabok noodles',
    'burger steak': '200g burger steak with gravy',
    'yum burger': '150g yum burger',
    'shanghai': '100g lumpiang shanghai fried spring roll',
    'lumpia shanghai': '100g lumpiang shanghai fried spring roll',
    'lumpia': '100g fried spring roll',
    'lumpiang sariwa': '150g fresh spring roll',
    'fresh lumpia': '150g fresh spring roll',
    'lumpiang ubod': '150g heart of palm spring roll',
    'tokwa\'t baboy': '150g tofu and pork',
    'tokwa baboy': '150g tofu and pork',
};

// ============================================================================
// Cache Functions
// ============================================================================

/**
 * Generate cache key for a food query
 */
const getCacheKey = (query: string): string => {
    const normalizedQuery = query.toLowerCase().trim();
    return `${NUTRITION_CACHE_PREFIX}${normalizedQuery}`;
};

/**
 * Get cached nutrition data
 */
const getCachedNutrition = async (query: string): Promise<NutritionData | null> => {
    try {
        const key = getCacheKey(query);
        const cached = await AsyncStorage.getItem(key);
        
        if (!cached) return null;
        
        const { data, timestamp } = JSON.parse(cached);
        
        // Check if cache has expired
        if (Date.now() - timestamp > CACHE_EXPIRATION_MS) {
            await AsyncStorage.removeItem(key);
            return null;
        }
        
        return data;
    } catch (error) {
        logger.error('[Nutrition] Cache read error:', error);
        return null;
    }
};

/**
 * Cache nutrition data
 */
const cacheNutrition = async (query: string, data: NutritionData): Promise<void> => {
    try {
        const key = getCacheKey(query);
        await AsyncStorage.setItem(key, JSON.stringify({
            data,
            timestamp: Date.now(),
        }));
    } catch (error) {
        logger.error('[Nutrition] Cache write error:', error);
    }
};

// ============================================================================
// API Functions
// ============================================================================

/**
 * Fetch nutrition data from CalorieNinjas API
 * 
 * @param foodName - Name of the food item
 * @param options - Optional portion size settings
 * @returns NutritionData or null if not found/error
 * 
 * @example
 * ```typescript
 * // Basic usage
 * const data = await fetchNutritionData('chicken adobo');
 * 
 * // With portion size
 * const data = await fetchNutritionData('fried rice', { portionSize: '1 cup' });
 * const data = await fetchNutritionData('pork bbq', { portionGrams: 150 });
 * ```
 */
export const fetchNutritionData = async (
    foodName: string,
    options: FetchNutritionOptions = {}
): Promise<NutritionData | null> => {
    const { portionSize, portionGrams, useCache = true } = options;
    
    if (!foodName || !foodName.trim()) {
        logger.warn('[Nutrition] Empty food name provided');
        return null;
    }
    
    // Build query with portion size
    let query = foodName.toLowerCase().trim();
    
    // Check for Filipino food mapping first
    const filipinoMapping = FILIPINO_FOOD_MAPPINGS[query];
    if (filipinoMapping) {
        query = filipinoMapping;
        logger.log('[Nutrition] Using Filipino mapping:', query);
    } else if (portionGrams) {
        query = `${portionGrams}g ${query}`;
    } else if (portionSize) {
        query = `${portionSize} ${query}`;
    }
    
    // Check cache first
    if (useCache) {
        const cached = await getCachedNutrition(query);
        if (cached) {
            logger.log('[Nutrition] Cache hit for:', query);
            return cached;
        }
    }
    
    // Check if online
    if (!isOnline()) {
        logger.warn('[Nutrition] Device offline, cannot fetch nutrition data');
        return null;
    }
    
    // Get API key
    const apiKey = getAPIKey();
    if (!apiKey) {
        logger.error('[Nutrition] API key not configured');
        return null;
    }
    
    try {
        logger.log('[Nutrition] Fetching data for:', query);
        
        const response = await fetch(
            `${API_NINJAS_NUTRITION_URL}?query=${encodeURIComponent(query)}`,
            {
                method: 'GET',
                headers: {
                    'X-Api-Key': apiKey,
                    'Content-Type': 'application/json',
                },
            }
        );
        
        if (!response.ok) {
            logger.error('[Nutrition] API error:', response.status, response.statusText);
            return null;
        }
        
        const data: NutritionAPIResponse = await response.json();
        
        if (!data.items || data.items.length === 0) {
            logger.warn('[Nutrition] No results found for:', query);
            return null;
        }
        
        // Aggregate nutrition data if multiple items returned
        const aggregated = aggregateNutritionItems(data.items);
        
        // Cache the result
        if (useCache) {
            await cacheNutrition(query, aggregated);
        }
        
        logger.log('[Nutrition] Successfully fetched data:', aggregated);
        return aggregated;
        
    } catch (error) {
        logger.error('[Nutrition] Fetch error:', error);
        return null;
    }
};

/**
 * Aggregate multiple nutrition items into one (for compound queries)
 */
const aggregateNutritionItems = (
    items: NutritionAPIResponse['items']
): NutritionData => {
    const aggregated: NutritionData = {
        name: items.map(i => i.name).join(' + '),
        serving_size_g: 0,
        calories: 0,
        protein_g: 0,
        carbs_g: 0,
        fat_g: 0,
        fiber_g: 0,
        sugar_g: 0,
        sodium_mg: 0,
        saturated_fat_g: 0,
        cholesterol_mg: 0,
    };
    
    for (const item of items) {
        aggregated.serving_size_g += item.serving_size_g || 0;
        aggregated.calories += item.calories || 0;
        aggregated.protein_g += item.protein_g || 0;
        aggregated.carbs_g += item.carbohydrates_total_g || 0;
        aggregated.fat_g += item.fat_total_g || 0;
        aggregated.fiber_g += item.fiber_g || 0;
        aggregated.sugar_g += item.sugar_g || 0;
        aggregated.sodium_mg += item.sodium_mg || 0;
        aggregated.saturated_fat_g += item.fat_saturated_g || 0;
        aggregated.cholesterol_mg += item.cholesterol_mg || 0;
    }
    
    // Round values
    aggregated.calories = Math.round(aggregated.calories);
    aggregated.protein_g = Math.round(aggregated.protein_g * 10) / 10;
    aggregated.carbs_g = Math.round(aggregated.carbs_g * 10) / 10;
    aggregated.fat_g = Math.round(aggregated.fat_g * 10) / 10;
    aggregated.fiber_g = Math.round(aggregated.fiber_g * 10) / 10;
    aggregated.sugar_g = Math.round(aggregated.sugar_g * 10) / 10;
    aggregated.sodium_mg = Math.round(aggregated.sodium_mg);
    aggregated.saturated_fat_g = Math.round(aggregated.saturated_fat_g * 10) / 10;
    aggregated.cholesterol_mg = Math.round(aggregated.cholesterol_mg);
    
    return aggregated;
};

/**
 * Estimate nutrition data based on similar foods (fallback)
 * Uses basic calculations for common food categories
 * 
 * @param foodName - Name of the food item
 * @param portionGrams - Portion size in grams
 * @returns Estimated NutritionData
 */
export const estimateNutritionData = (
    foodName: string,
    portionGrams: number = 200
): NutritionData => {
    const name = foodName.toLowerCase();
    
    // Basic estimation based on food category
    let caloriesPerGram = 1.5; // Default
    let proteinRatio = 0.1;
    let carbsRatio = 0.3;
    let fatRatio = 0.1;
    
    // Adjust based on keywords
    if (name.includes('rice') || name.includes('sinangag')) {
        caloriesPerGram = 1.3;
        proteinRatio = 0.03;
        carbsRatio = 0.28;
        fatRatio = 0.01;
    } else if (name.includes('chicken') || name.includes('manok')) {
        caloriesPerGram = 2.0;
        proteinRatio = 0.25;
        carbsRatio = 0.0;
        fatRatio = 0.1;
    } else if (name.includes('pork') || name.includes('baboy') || name.includes('lechon')) {
        caloriesPerGram = 2.5;
        proteinRatio = 0.2;
        carbsRatio = 0.0;
        fatRatio = 0.2;
    } else if (name.includes('beef') || name.includes('baka')) {
        caloriesPerGram = 2.5;
        proteinRatio = 0.25;
        carbsRatio = 0.0;
        fatRatio = 0.15;
    } else if (name.includes('fish') || name.includes('bangus') || name.includes('tilapia')) {
        caloriesPerGram = 1.2;
        proteinRatio = 0.2;
        carbsRatio = 0.0;
        fatRatio = 0.05;
    } else if (name.includes('vegetable') || name.includes('gulay') || name.includes('pinakbet')) {
        caloriesPerGram = 0.5;
        proteinRatio = 0.02;
        carbsRatio = 0.08;
        fatRatio = 0.02;
    } else if (name.includes('soup') || name.includes('sinigang') || name.includes('tinola')) {
        caloriesPerGram = 0.8;
        proteinRatio = 0.08;
        carbsRatio = 0.05;
        fatRatio = 0.05;
    } else if (name.includes('noodle') || name.includes('pancit') || name.includes('mami')) {
        caloriesPerGram = 1.5;
        proteinRatio = 0.08;
        carbsRatio = 0.25;
        fatRatio = 0.05;
    } else if (name.includes('fried') || name.includes('prito')) {
        caloriesPerGram = 2.5;
        fatRatio = 0.2;
    }
    
    return {
        name: foodName,
        serving_size_g: portionGrams,
        calories: Math.round(portionGrams * caloriesPerGram),
        protein_g: Math.round(portionGrams * proteinRatio * 10) / 10,
        carbs_g: Math.round(portionGrams * carbsRatio * 10) / 10,
        fat_g: Math.round(portionGrams * fatRatio * 10) / 10,
        fiber_g: Math.round(portionGrams * 0.02 * 10) / 10,
        sugar_g: Math.round(portionGrams * 0.02 * 10) / 10,
        sodium_mg: Math.round(portionGrams * 3),
        saturated_fat_g: Math.round(portionGrams * fatRatio * 0.3 * 10) / 10,
        cholesterol_mg: Math.round(portionGrams * 0.3),
    };
};

/**
 * Get nutrition data with fallback to estimation
 * Tries API first, falls back to estimation if unavailable
 */
export const getNutritionWithFallback = async (
    foodName: string,
    options: FetchNutritionOptions = {}
): Promise<{ data: NutritionData; source: 'api' | 'estimated' }> => {
    // Try API first
    const apiData = await fetchNutritionData(foodName, options);
    
    if (apiData) {
        return { data: apiData, source: 'api' };
    }
    
    // Fallback to estimation
    const portionGrams = options.portionGrams || 200;
    const estimated = estimateNutritionData(foodName, portionGrams);
    
    return { data: estimated, source: 'estimated' };
};

// ============================================================================
// Portion Size Helpers
// ============================================================================

/**
 * Common portion size presets for dropdown selection
 */
export const PORTION_SIZE_PRESETS: PortionSizePreset[] = [
    // General portions
    { id: 'small', name: 'Small', size_grams: 100, size_text: '100g', category: 'general', display_order: 1 },
    { id: 'regular', name: 'Regular', size_grams: 150, size_text: '150g', category: 'general', display_order: 2 },
    { id: 'large', name: 'Large', size_grams: 200, size_text: '200g', category: 'general', display_order: 3 },
    { id: 'extra-large', name: 'Extra Large', size_grams: 300, size_text: '300g', category: 'general', display_order: 4 },
    
    // Rice portions
    { id: 'rice-small', name: 'Small Rice', size_grams: 100, size_text: '100g rice', category: 'rice', display_order: 1 },
    { id: 'rice-regular', name: 'Regular Rice', size_grams: 150, size_text: '150g rice', category: 'rice', display_order: 2 },
    { id: 'rice-large', name: 'Large Rice', size_grams: 200, size_text: '200g rice', category: 'rice', display_order: 3 },
    
    // Cup-based
    { id: 'half-cup', name: '½ Cup', size_grams: 120, size_text: '0.5 cup', category: 'cup', display_order: 1 },
    { id: 'one-cup', name: '1 Cup', size_grams: 240, size_text: '1 cup', category: 'cup', display_order: 2 },
    { id: 'two-cups', name: '2 Cups', size_grams: 480, size_text: '2 cups', category: 'cup', display_order: 3 },
    
    // Bowl portions (for soups)
    { id: 'bowl-small', name: 'Small Bowl', size_grams: 300, size_text: '300g', category: 'bowl', display_order: 1 },
    { id: 'bowl-regular', name: 'Regular Bowl', size_grams: 450, size_text: '450g', category: 'bowl', display_order: 2 },
    { id: 'bowl-large', name: 'Large Bowl', size_grams: 600, size_text: '600g', category: 'bowl', display_order: 3 },
    
    // Drink portions
    { id: 'drink-small', name: 'Small (12oz)', size_grams: 355, size_text: '12oz', category: 'drink', display_order: 1 },
    { id: 'drink-regular', name: 'Regular (16oz)', size_grams: 473, size_text: '16oz', category: 'drink', display_order: 2 },
    { id: 'drink-large', name: 'Large (22oz)', size_grams: 650, size_text: '22oz', category: 'drink', display_order: 3 },
];

/**
 * Get portion presets by category
 */
export const getPortionPresetsByCategory = (category: string): PortionSizePreset[] => {
    return PORTION_SIZE_PRESETS
        .filter(p => p.category === category)
        .sort((a, b) => a.display_order - b.display_order);
};

/**
 * Get all general portion presets
 */
export const getGeneralPortionPresets = (): PortionSizePreset[] => {
    return getPortionPresetsByCategory('general');
};

/**
 * Parse serving size string to grams
 * Handles various formats: "150g", "1 cup", "1 serving", etc.
 */
export const parseServingSizeToGrams = (servingSize: string): number | null => {
    if (!servingSize) return null;
    
    const normalized = servingSize.toLowerCase().trim();
    
    // Try to find in presets
    const preset = PORTION_SIZE_PRESETS.find(
        p => p.size_text.toLowerCase() === normalized || p.name.toLowerCase() === normalized
    );
    if (preset) return preset.size_grams;
    
    // Parse grams directly (e.g., "150g", "200 grams")
    const gramsMatch = normalized.match(/^(\d+(?:\.\d+)?)\s*(?:g|grams?)$/);
    if (gramsMatch) return parseFloat(gramsMatch[1]);
    
    // Parse cups
    const cupsMatch = normalized.match(/^(\d+(?:\.\d+)?)\s*cups?$/);
    if (cupsMatch) return Math.round(parseFloat(cupsMatch[1]) * 240);
    
    // Parse servings (assume 200g per serving)
    const servingsMatch = normalized.match(/^(\d+(?:\.\d+)?)\s*servings?$/);
    if (servingsMatch) return Math.round(parseFloat(servingsMatch[1]) * 200);
    
    // Parse oz
    const ozMatch = normalized.match(/^(\d+(?:\.\d+)?)\s*(?:oz|ounces?)$/);
    if (ozMatch) return Math.round(parseFloat(ozMatch[1]) * 28.35);
    
    return null;
};

// ============================================================================
// Cache Management
// ============================================================================

/**
 * Clear all nutrition cache
 */
export const clearNutritionCache = async (): Promise<void> => {
    try {
        const keys = await AsyncStorage.getAllKeys();
        const nutritionKeys = keys.filter(k => k.startsWith(NUTRITION_CACHE_PREFIX));
        await AsyncStorage.multiRemove(nutritionKeys);
        logger.log('[Nutrition] Cache cleared');
    } catch (error) {
        logger.error('[Nutrition] Error clearing cache:', error);
    }
};

/**
 * Get cache statistics
 */
export const getNutritionCacheStats = async (): Promise<{ count: number; oldestTimestamp: number | null }> => {
    try {
        const keys = await AsyncStorage.getAllKeys();
        const nutritionKeys = keys.filter(k => k.startsWith(NUTRITION_CACHE_PREFIX));
        
        let oldestTimestamp: number | null = null;
        
        for (const key of nutritionKeys) {
            const cached = await AsyncStorage.getItem(key);
            if (cached) {
                const { timestamp } = JSON.parse(cached);
                if (!oldestTimestamp || timestamp < oldestTimestamp) {
                    oldestTimestamp = timestamp;
                }
            }
        }
        
        return {
            count: nutritionKeys.length,
            oldestTimestamp,
        };
    } catch (error) {
        logger.error('[Nutrition] Error getting cache stats:', error);
        return { count: 0, oldestTimestamp: null };
    }
};
