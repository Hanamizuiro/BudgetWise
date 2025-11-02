/**
 * Centralized type definitions for BudgetWise app
 * This file provides type safety across the entire application
 */

/**
 * DiningSpot represents a restaurant or dining location in the app
 * Maps to the dining_spots table in Supabase
 */
export type DiningSpot = {
    /** Unique identifier (maps from dining_spot_id in database) */
    id: string;
    
    /** Restaurant name */
    name: string;
    
    /** Restaurant description/bio */
    description: string | null;
    
    /** Physical address */
    address: string | null;
    
    /** Geographic coordinates */
    longitude: number;
    latitude: number;
    
    /** Price range indicator (1-4 scale: $, $$, $$$, $$$$) */
    price_range: number;
    
    /** Minimum menu item price (auto-calculated from menu) */
    min_price: number | null;
    
    /** Maximum menu item price (auto-calculated from menu) */
    max_price: number | null;
    
    /** Human-readable price range (e.g., "₱50 - ₱400") */
    price_range_text: string | null;
    
    /** Food category (e.g., Fast Food, Street Food, Filipino, etc.) */
    food_category: string | null;
    
    /** Main image URL */
    image_url: string | null;
    
    /** Logo image URL (different from main image) */
    logo_image: string | null;
    
    /** Contact phone number */
    phone: string | null;
    
    /** Website URL */
    website: string | null;
    
    /** Foodpanda storefront link */
    foodpanda_url: string | null;
    
    /** Operating hours */
    hours: string | null;
    
    /** Average rating (auto-calculated by database trigger) */
    average_rating: number;
    
    /** Total number of reviews (auto-calculated by database trigger) */
    total_reviews: number;
    
    /** Timestamps */
    created_at: string;
    updated_at: string;
};

/**
 * Sort options for dining spots list
 */
export type SortOption = 
    | 'none'
    | 'closest'
    | 'highest-rated'
    | 'recommended';

/**
 * User profile data
 */
export type UserProfile = {
    id: string;
    email: string;
    full_name?: string;
    avatar_url?: string;
    default_budget?: number;
    preferences?: Record<string, any>;
    created_at?: string;
    updated_at?: string;
};

/**
 * Review data structure
 */
export type Review = {
    id: string;
    dining_spot_id: string;
    user_id: string;
    rating: number;
    comment: string | null;
    created_at: string;
    updated_at: string;
    user?: {
        full_name: string;
        avatar_url: string | null;
    };
};

/**
 * Favorite data structure
 */
export type Favorite = {
    id: string;
    user_id: string;
    dining_spot_id: string;
    created_at: string;
};

/**
 * Menu category
 */
export type MenuCategory = {
    id: string;
    dining_spot_id: string;
    name: string;
    description: string | null;
    display_order: number;
    created_at: string;
    updated_at: string;
};

/**
 * Menu item
 */
export type MenuItem = {
    id: string;
    dining_spot_id: string;
    category_id: string;
    name: string;
    description: string | null;
    current_price: number;
    original_price: number | null;
    is_available: boolean;
    is_popular: boolean;
    image_url: string | null;
    allergens: string[] | null;
    dietary_tags: string[] | null;
    display_order: number;
    created_at: string;
    updated_at: string;
};

/**
 * User preferences
 */
export type UserPreferences = {
    user_id: string;
    food_categories: string[];
    default_budget: number;
    created_at: string;
    updated_at: string;
};

/**
 * Restaurant owner (admin feature)
 */
export type RestaurantOwner = {
    id: string;
    user_id: string;
    restaurant_name: string;
    business_email: string;
    business_phone: string | null;
    verification_status: 'pending' | 'approved' | 'rejected';
    verification_documents: string[] | null;
    approved_by: string | null;
    approved_at: string | null;
    rejection_reason: string | null;
    created_at: string;
    updated_at: string;
};

/**
 * Restaurant submission (admin feature)
 */
export type RestaurantSubmission = {
    id: string;
    owner_id: string;
    dining_spot_id: string | null;
    name: string;
    description: string | null;
    address: string;
    longitude: number | null;
    latitude: number | null;
    phone: string | null;
    website: string | null;
    status: 'pending' | 'approved' | 'rejected';
    reviewed_by: string | null;
    reviewed_at: string | null;
    rejection_reason: string | null;
    created_at: string;
    updated_at: string;
};
