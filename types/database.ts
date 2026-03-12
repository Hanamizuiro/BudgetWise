/**
 * Supabase Database Types
 *
 * This file provides strict typing for Supabase queries.
 * Use these types with the Supabase client for full type safety.
 *
 * Usage:
 * ```typescript
 * import { Database, Tables, Enums } from '@/types/database';
 *
 * // Type a query result
 * const { data } = await supabase
 *   .from('dining_spots')
 *   .select('*')
 *   .returns<Tables<'dining_spots'>[]>();
 * ```
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      dining_spots: {
        Row: {
          id: string;
          name: string;
          description: string | null;
          address: string | null;
          longitude: number;
          latitude: number;
          min_price: number | null;
          max_price: number | null;
          price_range_text: string | null;
          food_category: string | null;
          image_url: string | null;
          logo_image: string | null;
          phone: string | null;
          email: string | null;
          website: string | null;
          foodpanda_url: string | null;
          hours: string | null;
          accepts_gcash: boolean;
          average_rating: number;
          total_reviews: number;
          is_visible: boolean;
          has_menu: boolean;
          owner_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          description?: string | null;
          address?: string | null;
          longitude: number;
          latitude: number;
          min_price?: number | null;
          max_price?: number | null;
          price_range_text?: string | null;
          food_category?: string | null;
          image_url?: string | null;
          logo_image?: string | null;
          phone?: string | null;
          email?: string | null;
          website?: string | null;
          foodpanda_url?: string | null;
          hours?: string | null;
          accepts_gcash?: boolean;
          average_rating?: number;
          total_reviews?: number;
          is_visible?: boolean;
          has_menu?: boolean;
          owner_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          description?: string | null;
          address?: string | null;
          longitude?: number;
          latitude?: number;
          min_price?: number | null;
          max_price?: number | null;
          price_range_text?: string | null;
          food_category?: string | null;
          image_url?: string | null;
          logo_image?: string | null;
          phone?: string | null;
          email?: string | null;
          website?: string | null;
          foodpanda_url?: string | null;
          hours?: string | null;
          accepts_gcash?: boolean;
          average_rating?: number;
          total_reviews?: number;
          is_visible?: boolean;
          has_menu?: boolean;
          owner_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "dining_spots_owner_id_fkey";
            columns: ["owner_id"];
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      campus_services: {
        Row: {
          id: string;
          name: string;
          description: string | null;
          address: string | null;
          longitude: number;
          latitude: number;
          service_category: string;
          min_price: number | null;
          max_price: number | null;
          price_range_text: string | null;
          image_url: string | null;
          logo_image: string | null;
          phone: string | null;
          email: string | null;
          website: string | null;
          hours: string | null;
          accepts_gcash: boolean;
          average_rating: number;
          total_reviews: number;
          is_visible: boolean;
          has_items: boolean;
          owner_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          description?: string | null;
          address?: string | null;
          longitude: number;
          latitude: number;
          service_category: string;
          min_price?: number | null;
          max_price?: number | null;
          price_range_text?: string | null;
          image_url?: string | null;
          logo_image?: string | null;
          phone?: string | null;
          email?: string | null;
          website?: string | null;
          hours?: string | null;
          accepts_gcash?: boolean;
          average_rating?: number;
          total_reviews?: number;
          is_visible?: boolean;
          has_items?: boolean;
          owner_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          description?: string | null;
          address?: string | null;
          longitude?: number;
          latitude?: number;
          service_category?: string;
          min_price?: number | null;
          max_price?: number | null;
          price_range_text?: string | null;
          image_url?: string | null;
          logo_image?: string | null;
          phone?: string | null;
          email?: string | null;
          website?: string | null;
          hours?: string | null;
          accepts_gcash?: boolean;
          average_rating?: number;
          total_reviews?: number;
          is_visible?: boolean;
          has_items?: boolean;
          owner_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "campus_services_owner_id_fkey";
            columns: ["owner_id"];
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      favorites: {
        Row: {
          id: string;
          user_id: string;
          dining_spot_id: string | null;
          campus_service_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          dining_spot_id?: string | null;
          campus_service_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          dining_spot_id?: string | null;
          campus_service_id?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "favorites_dining_spot_id_fkey";
            columns: ["dining_spot_id"];
            referencedRelation: "dining_spots";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "favorites_campus_service_id_fkey";
            columns: ["campus_service_id"];
            referencedRelation: "campus_services";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "favorites_user_id_fkey";
            columns: ["user_id"];
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      service_items: {
        Row: {
          id: string;
          campus_service_id: string;
          name: string;
          description: string | null;
          price: number | null;
          category: string | null;
          is_available: boolean;
          sort_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          campus_service_id: string;
          name: string;
          description?: string | null;
          price?: number | null;
          category?: string | null;
          is_available?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          campus_service_id?: string;
          name?: string;
          description?: string | null;
          price?: number | null;
          category?: string | null;
          is_available?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "service_items_campus_service_id_fkey";
            columns: ["campus_service_id"];
            referencedRelation: "campus_services";
            referencedColumns: ["id"];
          },
        ];
      };
      menu_items: {
        Row: {
          id: string;
          dining_spot_id: string;
          section_id: string;
          name: string;
          description: string | null;
          price: number;
          image_url: string | null;
          is_available: boolean;
          is_popular: boolean;
          allergens: string[] | null;
          dietary_tags: string[] | null;
          spice_level: number | null;
          serving_size: string | null;
          calories: number | null;
          protein_g: number | null;
          carbs_g: number | null;
          fat_g: number | null;
          fiber_g: number | null;
          sugar_g: number | null;
          sodium_mg: number | null;
          saturated_fat_g: number | null;
          cholesterol_mg: number | null;
          serving_size_g: number | null;
          nutrition_source: "api" | "manual" | "estimated" | null;
          nutrition_fetched_at: string | null;
          display_order: number;
          has_variants: boolean;
          base_price: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          dining_spot_id: string;
          section_id: string;
          name: string;
          description?: string | null;
          price: number;
          image_url?: string | null;
          is_available?: boolean;
          is_popular?: boolean;
          allergens?: string[] | null;
          dietary_tags?: string[] | null;
          spice_level?: number | null;
          serving_size?: string | null;
          calories?: number | null;
          protein_g?: number | null;
          carbs_g?: number | null;
          fat_g?: number | null;
          fiber_g?: number | null;
          sugar_g?: number | null;
          sodium_mg?: number | null;
          saturated_fat_g?: number | null;
          cholesterol_mg?: number | null;
          serving_size_g?: number | null;
          nutrition_source?: "api" | "manual" | "estimated" | null;
          nutrition_fetched_at?: string | null;
          display_order?: number;
          has_variants?: boolean;
          base_price?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          dining_spot_id?: string;
          section_id?: string;
          name?: string;
          description?: string | null;
          price?: number;
          image_url?: string | null;
          is_available?: boolean;
          is_popular?: boolean;
          allergens?: string[] | null;
          dietary_tags?: string[] | null;
          spice_level?: number | null;
          serving_size?: string | null;
          calories?: number | null;
          protein_g?: number | null;
          carbs_g?: number | null;
          fat_g?: number | null;
          fiber_g?: number | null;
          sugar_g?: number | null;
          sodium_mg?: number | null;
          saturated_fat_g?: number | null;
          cholesterol_mg?: number | null;
          serving_size_g?: number | null;
          nutrition_source?: "api" | "manual" | "estimated" | null;
          nutrition_fetched_at?: string | null;
          display_order?: number;
          has_variants?: boolean;
          base_price?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "menu_items_dining_spot_id_fkey";
            columns: ["dining_spot_id"];
            referencedRelation: "dining_spots";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "menu_items_section_id_fkey";
            columns: ["section_id"];
            referencedRelation: "menu_sections";
            referencedColumns: ["id"];
          },
        ];
      };
      menu_sections: {
        Row: {
          id: string;
          dining_spot_id: string;
          name: string;
          description: string | null;
          display_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          dining_spot_id: string;
          name: string;
          description?: string | null;
          display_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          dining_spot_id?: string;
          name?: string;
          description?: string | null;
          display_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "menu_sections_dining_spot_id_fkey";
            columns: ["dining_spot_id"];
            referencedRelation: "dining_spots";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          id: string;
          email: string;
          full_name: string | null;
          avatar_url: string | null;
          default_budget: number | null;
          preferences: Json | null;
          role: "user" | "owner" | "admin";
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          email: string;
          full_name?: string | null;
          avatar_url?: string | null;
          default_budget?: number | null;
          preferences?: Json | null;
          role?: "user" | "owner" | "admin";
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          full_name?: string | null;
          avatar_url?: string | null;
          default_budget?: number | null;
          preferences?: Json | null;
          role?: "user" | "owner" | "admin";
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      reviews: {
        Row: {
          id: string;
          user_id: string;
          dining_spot_id: string | null;
          campus_service_id: string | null;
          rating: number;
          title: string | null;
          comment: string | null;
          photo_urls: string[] | null;
          visit_date: string | null;
          helpful_count: number;
          unhelpful_count: number;
          is_visible: boolean;
          is_hidden: boolean;
          is_verified: boolean | null;
          moderation_reason: string | null;
          moderated_at: string | null;
          moderated_by: string | null;
          reply_text: string | null;
          reply_author_id: string | null;
          reply_author_role: string | null;
          reply_created_at: string | null;
          reply_updated_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          dining_spot_id?: string | null;
          campus_service_id?: string | null;
          rating: number;
          title?: string | null;
          comment?: string | null;
          photo_urls?: string[] | null;
          visit_date?: string | null;
          helpful_count?: number;
          unhelpful_count?: number;
          is_visible?: boolean;
          is_hidden?: boolean;
          is_verified?: boolean | null;
          moderation_reason?: string | null;
          moderated_at?: string | null;
          moderated_by?: string | null;
          reply_text?: string | null;
          reply_author_id?: string | null;
          reply_author_role?: string | null;
          reply_created_at?: string | null;
          reply_updated_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          dining_spot_id?: string | null;
          campus_service_id?: string | null;
          rating?: number;
          title?: string | null;
          comment?: string | null;
          photo_urls?: string[] | null;
          visit_date?: string | null;
          helpful_count?: number;
          unhelpful_count?: number;
          is_visible?: boolean;
          is_hidden?: boolean;
          is_verified?: boolean | null;
          moderation_reason?: string | null;
          moderated_at?: string | null;
          moderated_by?: string | null;
          reply_text?: string | null;
          reply_author_id?: string | null;
          reply_author_role?: string | null;
          reply_created_at?: string | null;
          reply_updated_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reviews_dining_spot_id_fkey";
            columns: ["dining_spot_id"];
            referencedRelation: "dining_spots";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reviews_campus_service_id_fkey";
            columns: ["campus_service_id"];
            referencedRelation: "campus_services";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reviews_user_id_fkey";
            columns: ["user_id"];
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      restaurant_owners: {
        Row: {
          id: string;
          user_id: string;
          business_name: string;
          owner_name: string;
          phone: string;
          email: string;
          verification_status: "pending" | "approved" | "rejected";
          verification_documents: string[] | null;
          rejection_reason: string | null;
          approved_by: string | null;
          approved_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          business_name: string;
          owner_name: string;
          phone: string;
          email: string;
          verification_status?: "pending" | "approved" | "rejected";
          verification_documents?: string[] | null;
          rejection_reason?: string | null;
          approved_by?: string | null;
          approved_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          business_name?: string;
          owner_name?: string;
          phone?: string;
          email?: string;
          verification_status?: "pending" | "approved" | "rejected";
          verification_documents?: string[] | null;
          rejection_reason?: string | null;
          approved_by?: string | null;
          approved_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "restaurant_owners_user_id_fkey";
            columns: ["user_id"];
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      spot_submissions: {
        Row: {
          id: string;
          owner_id: string;
          name: string;
          description: string | null;
          address: string;
          latitude: number;
          longitude: number;
          price_range: number;
          food_category: string | null;
          phone: string | null;
          website: string | null;
          foodpanda_url: string | null;
          hours: string | null;
          image_url: string | null;
          logo_image: string | null;
          submission_status:
            | "pending"
            | "approved"
            | "rejected"
            | "changes_requested";
          admin_notes: string | null;
          rejection_reason: string | null;
          reviewed_by: string | null;
          reviewed_at: string | null;
          dining_spot_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          owner_id: string;
          name: string;
          description?: string | null;
          address: string;
          latitude: number;
          longitude: number;
          price_range?: number;
          food_category?: string | null;
          phone?: string | null;
          website?: string | null;
          foodpanda_url?: string | null;
          hours?: string | null;
          image_url?: string | null;
          logo_image?: string | null;
          submission_status?:
            | "pending"
            | "approved"
            | "rejected"
            | "changes_requested";
          admin_notes?: string | null;
          rejection_reason?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          dining_spot_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          owner_id?: string;
          name?: string;
          description?: string | null;
          address?: string;
          latitude?: number;
          longitude?: number;
          price_range?: number;
          food_category?: string | null;
          phone?: string | null;
          website?: string | null;
          foodpanda_url?: string | null;
          hours?: string | null;
          image_url?: string | null;
          logo_image?: string | null;
          submission_status?:
            | "pending"
            | "approved"
            | "rejected"
            | "changes_requested";
          admin_notes?: string | null;
          rejection_reason?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          dining_spot_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "spot_submissions_owner_id_fkey";
            columns: ["owner_id"];
            referencedRelation: "restaurant_owners";
            referencedColumns: ["id"];
          },
        ];
      };
      user_preferences: {
        Row: {
          user_id: string;
          dietary_preferences: string[] | null;
          cuisine_preferences: string[] | null;
          price_preference: number | null;
          max_distance_km: number | null;
          notifications_enabled: boolean;
          location_sharing_enabled: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          dietary_preferences?: string[] | null;
          cuisine_preferences?: string[] | null;
          price_preference?: number | null;
          max_distance_km?: number | null;
          notifications_enabled?: boolean;
          location_sharing_enabled?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          dietary_preferences?: string[] | null;
          cuisine_preferences?: string[] | null;
          price_preference?: number | null;
          max_distance_km?: number | null;
          notifications_enabled?: boolean;
          location_sharing_enabled?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_preferences_user_id_fkey";
            columns: ["user_id"];
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      reviews_with_profiles: {
        Row: {
          id: string | null;
          restaurant_id: string | null;
          dining_spot_id: string | null;
          campus_service_id: string | null;
          user_id: string | null;
          rating: number | null;
          title: string | null;
          comment: string | null;
          visit_date: string | null;
          photo_urls: string[] | null;
          helpful_count: number | null;
          unhelpful_count: number | null;
          is_visible: boolean | null;
          is_hidden: boolean | null;
          is_verified: boolean | null;
          moderation_reason: string | null;
          moderated_at: string | null;
          reply_text: string | null;
          reply_author_id: string | null;
          reply_author_role: string | null;
          reply_created_at: string | null;
          reply_updated_at: string | null;
          created_at: string | null;
          updated_at: string | null;
          user_name: string | null;
          user_avatar: string | null;
        };
        Relationships: [];
      };
    };
    Functions: {
      get_nearby_restaurants: {
        Args: {
          user_lat: number;
          user_lng: number;
          radius_km?: number;
        };
        Returns: {
          id: string;
          name: string;
          description: string | null;
          address: string | null;
          latitude: number;
          longitude: number;
          distance_km: number;
          average_rating: number;
          total_reviews: number;
          price_range: number;
          food_category: string | null;
          image_url: string | null;
        }[];
      };
      search_restaurants: {
        Args: {
          search_query: string;
        };
        Returns: {
          id: string;
          name: string;
          description: string | null;
          address: string | null;
          average_rating: number;
          food_category: string | null;
          image_url: string | null;
        }[];
      };
    };
    Enums: {
      spot_type: "dining" | "campus_service";
      verification_status: "pending" | "approved" | "rejected";
      submission_status:
        | "pending"
        | "approved"
        | "rejected"
        | "changes_requested";
      user_role: "user" | "owner" | "admin";
      nutrition_source: "api" | "manual" | "estimated";
    };
  };
};

// ============================================================================
// Helper Types
// ============================================================================

/**
 * Extract the Row type from a table
 * Usage: Tables<'dining_spots'> => DiningSpot row type
 */
export type Tables<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];

/**
 * Extract the Insert type from a table
 * Usage: TablesInsert<'dining_spots'> => type for inserting a dining spot
 */
export type TablesInsert<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Insert"];

/**
 * Extract the Update type from a table
 * Usage: TablesUpdate<'dining_spots'> => type for updating a dining spot
 */
export type TablesUpdate<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Update"];

/**
 * Extract enum types
 * Usage: Enums<'spot_type'> => 'dining' | 'campus_service'
 */
export type Enums<T extends keyof Database["public"]["Enums"]> =
  Database["public"]["Enums"][T];

/**
 * Extract function argument types
 */
export type FunctionArgs<T extends keyof Database["public"]["Functions"]> =
  Database["public"]["Functions"][T]["Args"];

/**
 * Extract function return types
 */
export type FunctionReturns<T extends keyof Database["public"]["Functions"]> =
  Database["public"]["Functions"][T]["Returns"];
