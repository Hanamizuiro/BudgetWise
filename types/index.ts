/**
 * Centralized type definitions for BudgetWise app
 * This file provides type safety across the entire application
 */

// Re-export database types for Supabase operations
export type {
  Database,
  Enums,
  FunctionArgs,
  FunctionReturns,
  Tables,
  TablesInsert,
  TablesUpdate,
} from "./database";

// Re-export Mapbox types
export type {
  CameraProps,
  CameraRef,
  CircleLayerProps,
  CircleLayerStyle,
  DirectionsManeuver,
  DirectionsRoute,
  DirectionsStep,
  ImagesProps,
  LineLayerProps,
  LineLayerStyle,
  MapViewProps,
  MapViewRef,
  MapboxLocation,
  MarkerViewProps,
  PointAnnotationProps,
  ShapeSourceProps,
  SymbolLayerProps,
  SymbolLayerStyle,
  UserLocationProps,
} from "./mapbox";

/**
 * Spot type classification
 * - dining: Food establishments (restaurants, cafeterias, food stalls)
 * - campus_service: Non-food establishments (printing, souvenir shops, etc.)
 */
export type SpotType = "dining" | "campus_service";

/**
 * Campus service categories for non-food spots
 */
export type CampusServiceCategory =
  | "printing"
  | "photocopy"
  | "souvenir"
  | "laundry"
  | "school_supplies"
  | "services"
  | "other";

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

  /** Spot type: 'dining' for food, 'campus_service' for utilities */
  spot_type: SpotType;

  /** Category for campus services - comma-separated for multiple (null for dining spots) */
  service_category: string | null;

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

  /** Visibility flag - controls if spot is shown to users */
  is_visible?: boolean;

  /** Enable items/services list for campus services */
  has_items_list?: boolean;
};

/**
 * Extended DiningSpot with UI state for deep linking
 * Used when navigating from search results to highlight specific items
 */
export type DiningSpotWithHighlight = DiningSpot & {
  /** Menu item ID to highlight when opening bottom sheet */
  _highlightedMenuItemId?: string;
  /** Service item ID to highlight when opening bottom sheet */
  _highlightedServiceItemId?: string;
};

/**
 * Sort options for dining spots list
 */
export type SortOption = "none" | "closest" | "highest-rated" | "recommended";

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
  restaurant_id: string; // Consistent with reviewsService and database
  user_id: string;
  rating: number;
  title: string | null;
  comment: string | null;
  visit_date: string | null;
  photo_urls: string[] | null; // URLs of review photos
  created_at: string;
  updated_at: string;
  // Moderation fields
  is_hidden?: boolean;
  is_verified?: boolean;
  moderation_reason?: string | null;
  moderated_by?: string | null;
  moderated_at?: string | null;
  // Voting fields
  helpful_count?: number;
  unhelpful_count?: number;
  user?: {
    full_name: string;
    avatar_url: string | null;
  };
};

/**
 * Review vote type for helpful/unhelpful voting
 */
export type ReviewVote = {
  id: string;
  review_id: string;
  user_id: string;
  vote_type: "helpful" | "unhelpful";
  created_at: string;
};

/**
 * Review sort options for filtering and sorting
 */
export type ReviewSortOption =
  | "newest"
  | "oldest"
  | "highest_rating"
  | "lowest_rating"
  | "most_helpful";

/**
 * Favorite data structure
 */
export type Favorite = {
  id: string;
  user_id: string;
  restaurant_id: string; // Consistent naming with other types
  created_at: string;
  dining_spots?: DiningSpot; // Optional joined data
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
  section_id: string; // Fixed: was category_id
  name: string;
  description: string | null;
  price: number; // Fixed: was current_price
  image_url: string | null;
  is_available: boolean;
  is_popular: boolean;
  allergens: string[] | null; // Array of allergen strings
  dietary_tags: string[] | null; // vegetarian, vegan, gluten-free, etc.
  spice_level: number | null; // 0-5 scale
  serving_size: string | null;
  calories: number | null; // Calorie count
  // Extended nutrition fields
  protein_g: number | null; // Protein in grams
  carbs_g: number | null; // Carbohydrates in grams
  fat_g: number | null; // Total fat in grams
  fiber_g: number | null; // Dietary fiber in grams
  sugar_g: number | null; // Sugar in grams
  sodium_mg: number | null; // Sodium in milligrams
  saturated_fat_g: number | null; // Saturated fat in grams
  cholesterol_mg: number | null; // Cholesterol in milligrams
  serving_size_g: number | null; // Serving size in grams
  nutrition_source: "api" | "manual" | "estimated" | null; // Source of nutrition data
  nutrition_fetched_at: string | null; // When nutrition was last fetched
  display_order: number;
  has_variants: boolean; // Indicates if item has multiple variants
  base_price: number; // Base/starting price (typically lowest variant price)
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
  verification_status: "pending" | "approved" | "rejected";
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
  status: "pending" | "approved" | "rejected";
  reviewed_by: string | null;
  reviewed_at: string | null;
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
};

// =====================================================
// SUPABASE RESPONSE TYPES
// These types represent the shape of data returned from Supabase queries
// =====================================================

/**
 * Menu item with nested section and restaurant data
 * Used when querying menu_items with joins
 */
export type MenuItemWithSection = MenuItem & {
  menu_sections: {
    dining_spot_id: string;
    dining_spots: Pick<
      DiningSpot,
      | "id"
      | "name"
      | "latitude"
      | "longitude"
      | "average_rating"
      | "food_category"
    >;
  };
};

/**
 * Menu section with nested items
 */
export type MenuSectionWithItems = MenuCategory & {
  menu_items: MenuItem[];
};

/**
 * Dining spot with nested menu sections
 */
export type DiningSpotWithMenu = DiningSpot & {
  menu_sections: MenuSectionWithItems[];
};

/**
 * Review with user profile information (from view)
 */
export type ReviewWithProfile = Review & {
  user_name: string | null;
  user_avatar: string | null;
  user_avatar_url?: string | null; // Alternative field name from some queries
  // User's vote on this review (if they've voted)
  user_vote?: "helpful" | "unhelpful" | null;
};

/**
 * Restaurant submission with owner details (admin)
 */
export type RestaurantSubmissionWithOwner = RestaurantSubmission & {
  restaurant_owners?: RestaurantOwner & {
    profiles?: UserProfile;
  };
};

/**
 * Audit log entry for admin tracking
 */
export type AuditLogEntry = {
  id: string;
  table_name: string;
  record_id: string;
  action: "INSERT" | "UPDATE" | "DELETE";
  old_values: Record<string, unknown> | null;
  new_values: Record<string, unknown> | null;
  performed_by: string | null;
  performed_at: string;
};

/**
 * Generic Supabase error type
 */
export type SupabaseError = {
  message: string;
  details?: string;
  hint?: string;
  code?: string;
};

/**
 * API response wrapper for service functions
 */
export type ServiceResult<T> =
  | {
      success: true;
      data: T;
    }
  | {
      success: false;
      error: string;
    };

// =====================================================
// LOGGER TYPES
// =====================================================

/**
 * Loggable value types for type-safe logging
 */
export type LogValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | Error
  | object
  | unknown;

/**
 * Logger arguments type
 */
export type LogArgs = LogValue[];

// =====================================================
// GEOJSON TYPES
// For map routing and geometry
// =====================================================

/**
 * GeoJSON LineString geometry for routes
 */
export type LineStringGeometry = {
  type: "LineString";
  coordinates: [number, number][]; // [longitude, latitude]
};

/**
 * GeoJSON Feature for route display
 */
export type RouteFeature = {
  type: "Feature";
  geometry: LineStringGeometry;
  properties: Record<string, unknown>;
};

/**
 * Route step from directions API
 */
export type RouteStep = {
  distance: number;
  duration: number;
  maneuver: {
    type: string;
    instruction: string;
    modifier?: string;
    location?: [number, number]; // [longitude, latitude]
  };
};
