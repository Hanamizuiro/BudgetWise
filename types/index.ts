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
 * Spot type classification for unified views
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
  /** Unique identifier */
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

  /** Minimum menu item price (auto-calculated from menu) */
  min_price: number | null;

  /** Maximum menu item price (auto-calculated from menu) */
  max_price: number | null;

  /** Human-readable price range (e.g., "₱50 - ₱400") */
  price_range_text?: string | null;
  /** Legacy numeric price range bucket (backward compatibility) */
  price_range?: number | null;

  /** Food category (e.g., Fast Food, Street Food, Filipino, etc.) */
  food_category?: string | null;
  /** Legacy compatibility for mixed fixtures */
  service_category?: string | null;

  /** Main image URL */
  image_url?: string | null;

  /** Logo image URL (different from main image) */
  logo_image?: string | null;

  /** Contact phone number */
  phone?: string | null;

  /** Email address */
  email?: string | null;

  /** Website URL */
  website?: string | null;

  /** Foodpanda storefront link */
  foodpanda_url?: string | null;

  /** Operating hours */
  hours?: string | null;

  /** Accepts GCash payment */
  accepts_gcash?: boolean;

  /** Average rating (auto-calculated by database trigger) */
  average_rating: number;

  /** Total number of reviews (auto-calculated by database trigger) */
  total_reviews: number;

  /** Visibility flag - controls if spot is shown to users */
  is_visible?: boolean;

  /** Whether menu items exist for this spot */
  has_menu?: boolean;

  /** Whether pickup orders are enabled for this spot */
  pickup_orders_enabled?: boolean;

  /** Owner user ID */
  owner_id?: string | null;

  /** Timestamps */
  created_at: string;
  updated_at: string;

  /** Distance from user (calculated at runtime) */
  distance?: number;
  /** Formatted distance string (e.g., "1.2 km") */
  distanceText?: string;
};

/**
 * CampusService represents a non-food service location (printing, souvenirs, etc.)
 * Maps to the campus_services table in Supabase
 */
export type CampusService = {
  /** Unique identifier */
  id: string;

  /** Service name */
  name: string;

  /** Service description */
  description: string | null;

  /** Physical address */
  address: string | null;

  /** Geographic coordinates */
  longitude: number;
  latitude: number;

  /** Service category (printing, photocopy, souvenir, etc.) */
  service_category: string;
  /** Legacy compatibility for mixed fixtures */
  food_category?: string | null;

  /** Minimum item price */
  min_price: number | null;

  /** Maximum item price */
  max_price: number | null;

  /** Human-readable price range */
  price_range_text: string | null;
  /** Legacy numeric price range bucket (backward compatibility) */
  price_range?: number | null;

  /** Main image URL */
  image_url?: string | null;

  /** Logo image URL */
  logo_image?: string | null;

  /** Contact phone number */
  phone?: string | null;

  /** Email address */
  email?: string | null;

  /** Website URL */
  website?: string | null;
  /** Legacy compatibility for shared spot fixtures */
  foodpanda_url?: string | null;

  /** Operating hours */
  hours?: string | null;

  /** Accepts GCash payment */
  accepts_gcash?: boolean;

  /** Average rating */
  average_rating: number;

  /** Total number of reviews */
  total_reviews: number;

  /** Visibility flag */
  is_visible?: boolean;

  /** Whether service items exist for this spot */
  has_items?: boolean;

  /** Owner user ID */
  owner_id?: string | null;

  /** Timestamps */
  created_at: string;
  updated_at: string;
};

/**
 * Unified spot type for map display and search results
 * Can be either a dining spot or campus service
 */
export type UnifiedSpot =
  | (DiningSpot & { spot_type: "dining" })
  | (CampusService & { spot_type: "campus_service" });

/**
 * Extended UnifiedSpot with UI state for deep linking
 * Used when navigating from search results to highlight specific items
 */
export type UnifiedSpotWithHighlight =
  | (DiningSpot & { spot_type: "dining"; _highlightedMenuItemId?: string })
  | (CampusService & {
      spot_type: "campus_service";
      _highlightedServiceItemId?: string;
    });

/**
 * Extended DiningSpot with UI state for deep linking
 * Used when navigating from search results to highlight specific items
 */
export type DiningSpotWithHighlight = DiningSpot & {
  /** Menu item ID to highlight when opening bottom sheet */
  _highlightedMenuItemId?: string;
};

/**
 * Extended CampusService with UI state for deep linking
 */
export type CampusServiceWithHighlight = CampusService & {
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
  user_id: string;
  dining_spot_id?: string | null;
  campus_service_id?: string | null;
  /** Legacy alias retained for backward compatibility */
  restaurant_id?: string | null;
  rating: number;
  title?: string | null;
  comment: string | null;
  visit_date?: string | null;
  photo_urls?: string[] | null;
  helpful_count?: number;
  unhelpful_count?: number;
  is_visible?: boolean;
  is_hidden?: boolean; // Admin moderation - hidden from public view
  is_verified?: boolean; // Admin moderation - verified as legitimate
  moderation_reason?: string | null; // Admin moderation - reason for moderation action
  moderated_at?: string | null; // Admin moderation - timestamp of moderation
  reply_text?: string | null;
  reply_author_id?: string | null;
  reply_author_role?: "owner" | "admin" | "collaborator" | null;
  reply_created_at?: string | null;
  reply_updated_at?: string | null;
  created_at: string;
  updated_at: string;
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
  user_id?: string;
  dining_spot_id?: string | null;
  campus_service_id?: string | null;
  /** Legacy alias retained for backward compatibility */
  restaurant_id?: string | null;
  created_at?: string;
  dining_spots?: DiningSpot;
  campus_services?: CampusService;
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
 * Service item for campus services (printing, souvenirs, etc.)
 * Maps to the service_items table in Supabase
 */
export type ServiceItem = {
  id: string;
  campus_service_id: string;
  name: string;
  description: string | null;
  price: number | null; // Can be null if price varies
  category: string | null; // 'Printing', 'Photocopy', 'Binding', 'Apparel', etc.
  is_available: boolean;
  sort_order: number;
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
  user_avatar_url?: string | null;
  reply_author_name?: string | null;
  reply_author_avatar?: string | null;
  // User's vote on this review (if they've voted)
  user_vote?: "helpful" | "unhelpful" | null;
};

/**
 * Restaurant submission with owner details (admin)
 */
export type RestaurantSubmissionWithOwner = RestaurantSubmission & {
  restaurant_owners?: RestaurantOwner & {
    users_profiles?: UserProfile;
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

export interface SearchResult {
  type: "restaurant" | "menu_item" | "service_item";
  relevanceScore: number;
  distance?: number;
  distanceText?: string;
  restaurant?: DiningSpot & { matchReason: string };
  menuItem?: {
    id: string;
    name: string;
    description: string | null;
    price: number;
    calories: number | null;
    is_popular: boolean;
    restaurantName: string;
    restaurantId: string;
    matchReason: string;
  };
  serviceItem?: {
    id: string;
    name: string;
    description: string | null;
    price: number | null;
    category: string | null;
    spotName: string;
    spotId: string;
    matchReason: string;
  };
}

export interface ServiceItemQueryResult {
  id: string;
  name: string;
  description: string | null;
  price: number;
  category: string | null;
  campus_service_id: string;
  campus_services: {
    id: string;
    name: string;
    latitude: number;
    longitude: number;
    average_rating: number;
    service_category: string;
    has_items: boolean;
  };
}
