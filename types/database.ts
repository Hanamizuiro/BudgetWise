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
          pickup_orders_enabled: boolean;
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
          pickup_orders_enabled?: boolean;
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
          pickup_orders_enabled?: boolean;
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
      admin_users: {
        Row: {
          id: string;
          user_id: string;
          role: string;
          permissions: Json | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          role?: string;
          permissions?: Json | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          role?: string;
          permissions?: Json | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      app_quality_signals: {
        Row: {
          id: string;
          user_id: string | null;
          event_type: string;
          metric_value: number | null;
          metadata: Json | null;
          occurred_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string | null;
          event_type: string;
          metric_value?: number | null;
          metadata?: Json | null;
          occurred_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string | null;
          event_type?: string;
          metric_value?: number | null;
          metadata?: Json | null;
          occurred_at?: string;
        };
        Relationships: [];
      };
      error_logs: {
        Row: {
          id: string;
          error_message: string;
          error_stack: string | null;
          error_name: string | null;
          severity: string;
          component: string | null;
          action: string | null;
          screen: string | null;
          user_id: string | null;
          device_info: Json | null;
          app_version: string | null;
          metadata: Json | null;
          created_at: string;
          synced_to_sentry: boolean | null;
        };
        Insert: {
          id?: string;
          error_message: string;
          error_stack?: string | null;
          error_name?: string | null;
          severity: string;
          component?: string | null;
          action?: string | null;
          screen?: string | null;
          user_id?: string | null;
          device_info?: Json | null;
          app_version?: string | null;
          metadata?: Json | null;
          created_at?: string;
          synced_to_sentry?: boolean | null;
        };
        Update: {
          id?: string;
          error_message?: string;
          error_stack?: string | null;
          error_name?: string | null;
          severity?: string;
          component?: string | null;
          action?: string | null;
          screen?: string | null;
          user_id?: string | null;
          device_info?: Json | null;
          app_version?: string | null;
          metadata?: Json | null;
          created_at?: string;
          synced_to_sentry?: boolean | null;
        };
        Relationships: [];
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
      pickup_orders: {
        Row: {
          id: string;
          user_id: string;
          dining_spot_id: string;
          pickup_date: string;
          pickup_time: string;
          notes: string | null;
          customer_name: string | null;
          owner_notes: string | null;
          status:
            | "pending"
            | "accepted"
            | "denied"
            | "ready"
            | "completed"
            | "cancelled";
          total_amount: string | number;
          items_count: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          dining_spot_id: string;
          pickup_date: string;
          pickup_time: string;
          notes?: string | null;
          customer_name?: string | null;
          owner_notes?: string | null;
          status?:
            | "pending"
            | "accepted"
            | "denied"
            | "ready"
            | "completed"
            | "cancelled";
          total_amount?: string | number;
          items_count?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          dining_spot_id?: string;
          pickup_date?: string;
          pickup_time?: string;
          notes?: string | null;
          customer_name?: string | null;
          owner_notes?: string | null;
          status?:
            | "pending"
            | "accepted"
            | "denied"
            | "ready"
            | "completed"
            | "cancelled";
          total_amount?: string | number;
          items_count?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pickup_orders_dining_spot_id_fkey";
            columns: ["dining_spot_id"];
            referencedRelation: "dining_spots";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pickup_orders_user_id_fkey";
            columns: ["user_id"];
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      pickup_order_items: {
        Row: {
          id: string;
          pickup_order_id: string;
          menu_item_id: string | null;
          item_name: string;
          variant_name: string | null;
          quantity: number;
          unit_price: string | number;
          subtotal: string | number;
          created_at: string;
        };
        Insert: {
          id?: string;
          pickup_order_id: string;
          menu_item_id?: string | null;
          item_name: string;
          variant_name?: string | null;
          quantity: number;
          unit_price: string | number;
          subtotal: string | number;
          created_at?: string;
        };
        Update: {
          id?: string;
          pickup_order_id?: string;
          menu_item_id?: string | null;
          item_name?: string;
          variant_name?: string | null;
          quantity?: number;
          unit_price?: string | number;
          subtotal?: string | number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pickup_order_items_pickup_order_id_fkey";
            columns: ["pickup_order_id"];
            referencedRelation: "pickup_orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pickup_order_items_menu_item_id_fkey";
            columns: ["menu_item_id"];
            referencedRelation: "menu_items";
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
      menu_item_price_history: {
        Row: {
          id: string;
          menu_item_id: string;
          old_price: number;
          new_price: number;
          changed_at: string;
          changed_by: string | null;
        };
        Insert: {
          id?: string;
          menu_item_id: string;
          old_price: number;
          new_price: number;
          changed_at?: string;
          changed_by?: string | null;
        };
        Update: {
          id?: string;
          menu_item_id?: string;
          old_price?: number;
          new_price?: number;
          changed_at?: string;
          changed_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "menu_item_price_history_menu_item_id_fkey";
            columns: ["menu_item_id"];
            referencedRelation: "menu_items";
            referencedColumns: ["id"];
          },
        ];
      };
      menu_item_variants: {
        Row: {
          id: string;
          menu_item_id: string;
          name: string;
          price: number | null;
          size_value: string | null;
          is_default: boolean;
          sort_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          menu_item_id: string;
          name: string;
          price?: number | null;
          size_value?: string | null;
          is_default?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          menu_item_id?: string;
          name?: string;
          price?: number | null;
          size_value?: string | null;
          is_default?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "menu_item_variants_menu_item_id_fkey";
            columns: ["menu_item_id"];
            referencedRelation: "menu_items";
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
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          dining_spot_id: string;
          name: string;
          description?: string | null;
          display_order?: number;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          dining_spot_id?: string;
          name?: string;
          description?: string | null;
          display_order?: number;
          is_active?: boolean;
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
      users_profiles: {
        Row: {
          id: string;
          email: string;
          full_name: string | null;
          avatar_url: string | null;
          default_budget: number | null;
          preferences: Json | null;
          school_email: string | null;
          school_email_verified: boolean | null;
          school_email_verified_at: string | null;
          school_email_verification_sent_at: string | null;
          school_email_verification_token_hash: string | null;
          school_email_verification_expires_at: string | null;
          school_email_last_changed_at: string | null;
          program: string | null;
          section: string | null;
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
          school_email?: string | null;
          school_email_verified?: boolean | null;
          school_email_verified_at?: string | null;
          school_email_verification_sent_at?: string | null;
          school_email_verification_token_hash?: string | null;
          school_email_verification_expires_at?: string | null;
          school_email_last_changed_at?: string | null;
          program?: string | null;
          section?: string | null;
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
          school_email?: string | null;
          school_email_verified?: boolean | null;
          school_email_verified_at?: string | null;
          school_email_verification_sent_at?: string | null;
          school_email_verification_token_hash?: string | null;
          school_email_verification_expires_at?: string | null;
          school_email_last_changed_at?: string | null;
          program?: string | null;
          section?: string | null;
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
      review_votes: {
        Row: {
          id: string;
          review_id: string;
          user_id: string;
          vote_type: "helpful" | "unhelpful";
          created_at: string;
        };
        Insert: {
          id?: string;
          review_id: string;
          user_id: string;
          vote_type: "helpful" | "unhelpful";
          created_at?: string;
        };
        Update: {
          id?: string;
          review_id?: string;
          user_id?: string;
          vote_type?: "helpful" | "unhelpful";
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "review_votes_review_id_fkey";
            columns: ["review_id"];
            referencedRelation: "reviews";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "review_votes_user_id_fkey";
            columns: ["user_id"];
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      recommendation_events: {
        Row: {
          id: string;
          user_id: string;
          event_key: string;
          event_type: string;
          entity_type: string;
          entity_id: string;
          spot_id: string | null;
          category: string | null;
          metadata: Json;
          occurred_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          event_key: string;
          event_type: string;
          entity_type: string;
          entity_id: string;
          spot_id?: string | null;
          category?: string | null;
          metadata?: Json;
          occurred_at?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          event_key?: string;
          event_type?: string;
          entity_type?: string;
          entity_id?: string;
          spot_id?: string | null;
          category?: string | null;
          metadata?: Json;
          occurred_at?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "recommendation_events_spot_id_fkey";
            columns: ["spot_id"];
            referencedRelation: "dining_spots";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "recommendation_events_user_id_fkey";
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
            referencedRelation: "users_profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      restaurant_collaborators: {
        Row: {
          id: string;
          dining_spot_id: string;
          user_id: string | null;
          invited_by: string;
          invite_code: string | null;
          status: "pending" | "accepted" | "revoked";
          created_at: string;
          accepted_at: string | null;
        };
        Insert: {
          id?: string;
          dining_spot_id: string;
          user_id?: string | null;
          invited_by: string;
          invite_code?: string | null;
          status?: "pending" | "accepted" | "revoked";
          created_at?: string;
          accepted_at?: string | null;
        };
        Update: {
          id?: string;
          dining_spot_id?: string;
          user_id?: string | null;
          invited_by?: string;
          invite_code?: string | null;
          status?: "pending" | "accepted" | "revoked";
          created_at?: string;
          accepted_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "restaurant_collaborators_dining_spot_id_fkey";
            columns: ["dining_spot_id"];
            referencedRelation: "dining_spots";
            referencedColumns: ["id"];
          },
        ];
      };
      reports: {
        Row: {
          id: string;
          reporter_id: string;
          target_type: string;
          target_id: string;
          category: string;
          description: string | null;
          metadata: Json | null;
          status: "pending" | "under_review" | "resolved" | "dismissed";
          resolved_by: string | null;
          resolution_notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          reporter_id: string;
          target_type: string;
          target_id: string;
          category: string;
          description?: string | null;
          metadata?: Json | null;
          status?: "pending" | "under_review" | "resolved" | "dismissed";
          resolved_by?: string | null;
          resolution_notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          reporter_id?: string;
          target_type?: string;
          target_id?: string;
          category?: string;
          description?: string | null;
          metadata?: Json | null;
          status?: "pending" | "under_review" | "resolved" | "dismissed";
          resolved_by?: string | null;
          resolution_notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reports_reporter_id_fkey";
            columns: ["reporter_id"];
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reports_resolved_by_fkey";
            columns: ["resolved_by"];
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      restaurant_submissions: {
        Row: {
          id: string;
          owner_id: string;
          name: string;
          description: string | null;
          address: string;
          latitude: number;
          longitude: number;
          price_range: number | null;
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
          price_range?: number | null;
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
          price_range?: number | null;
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
            foreignKeyName: "restaurant_submissions_owner_id_fkey";
            columns: ["owner_id"];
            referencedRelation: "restaurant_owners";
            referencedColumns: ["id"];
          },
        ];
      };
      sales_transactions: {
        Row: {
          id: string;
          dining_spot_id: string;
          total_amount: string | number;
          items_count: number;
          notes: string | null;
          local_id: string | null;
          sold_at: string;
          synced_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          dining_spot_id: string;
          total_amount?: string | number;
          items_count?: number;
          notes?: string | null;
          local_id?: string | null;
          sold_at?: string;
          synced_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          dining_spot_id?: string;
          total_amount?: string | number;
          items_count?: number;
          notes?: string | null;
          local_id?: string | null;
          sold_at?: string;
          synced_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "sales_transactions_dining_spot_id_fkey";
            columns: ["dining_spot_id"];
            referencedRelation: "dining_spots";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "transaction_items_transaction_id_fkey";
            columns: ["id"];
            referencedRelation: "transaction_items";
            referencedColumns: ["transaction_id"];
          },
        ];
      };
      transaction_items: {
        Row: {
          id: string;
          transaction_id: string;
          menu_item_id: string | null;
          menu_item_name: string;
          quantity: number;
          unit_price: string | number;
          subtotal: string | number;
          created_at: string;
        };
        Insert: {
          id?: string;
          transaction_id: string;
          menu_item_id?: string | null;
          menu_item_name: string;
          quantity?: number;
          unit_price: string | number;
          subtotal: string | number;
          created_at?: string;
        };
        Update: {
          id?: string;
          transaction_id?: string;
          menu_item_id?: string | null;
          menu_item_name?: string;
          quantity?: number;
          unit_price?: string | number;
          subtotal?: string | number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "transaction_items_transaction_id_fkey";
            columns: ["transaction_id"];
            referencedRelation: "sales_transactions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "transaction_items_menu_item_id_fkey";
            columns: ["menu_item_id"];
            referencedRelation: "menu_items";
            referencedColumns: ["id"];
          },
        ];
      };
      spot_analytics: {
        Row: {
          spot_id: string;
          date: string;
          view_count: number;
          unique_viewers: number;
          favorites_added: number;
          favorites_removed: number;
          reviews_added: number;
          clicks_from_map: number;
          clicks_from_search: number;
          clicks_from_recommendations: number;
        };
        Insert: {
          spot_id: string;
          date: string;
          view_count?: number;
          unique_viewers?: number;
          favorites_added?: number;
          favorites_removed?: number;
          reviews_added?: number;
          clicks_from_map?: number;
          clicks_from_search?: number;
          clicks_from_recommendations?: number;
        };
        Update: {
          spot_id?: string;
          date?: string;
          view_count?: number;
          unique_viewers?: number;
          favorites_added?: number;
          favorites_removed?: number;
          reviews_added?: number;
          clicks_from_map?: number;
          clicks_from_search?: number;
          clicks_from_recommendations?: number;
        };
        Relationships: [];
      };
      support_messages: {
        Row: {
          id: string;
          user_id: string | null;
          user_email: string;
          message_type: string;
          subject: string | null;
          message: string;
          app_version: string | null;
          status: "pending" | "in_progress" | "resolved" | "closed";
          admin_notes: string | null;
          resolved_by: string | null;
          resolved_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string | null;
          user_email: string;
          message_type: string;
          subject?: string | null;
          message: string;
          app_version?: string | null;
          status?: "pending" | "in_progress" | "resolved" | "closed";
          admin_notes?: string | null;
          resolved_by?: string | null;
          resolved_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string | null;
          user_email?: string;
          message_type?: string;
          subject?: string | null;
          message?: string;
          app_version?: string | null;
          status?: "pending" | "in_progress" | "resolved" | "closed";
          admin_notes?: string | null;
          resolved_by?: string | null;
          resolved_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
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
      store_updates: {
        Row: {
          id: string;
          dining_spot_id: string;
          update_type: string;
          title: string;
          description: string | null;
          metadata: Json | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          dining_spot_id: string;
          update_type: string;
          title: string;
          description?: string | null;
          metadata?: Json | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          dining_spot_id?: string;
          update_type?: string;
          title?: string;
          description?: string | null;
          metadata?: Json | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "store_updates_dining_spot_id_fkey";
            columns: ["dining_spot_id"];
            referencedRelation: "dining_spots";
            referencedColumns: ["id"];
          },
        ];
      };
      user_activation_events: {
        Row: {
          id: string;
          user_id: string;
          event_name: string;
          occurred_at: string;
          metadata: Json | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          event_name: string;
          occurred_at?: string;
          metadata?: Json | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          event_name?: string;
          occurred_at?: string;
          metadata?: Json | null;
        };
        Relationships: [];
      };
      user_notifications: {
        Row: {
          id: string;
          user_id: string;
          restaurant_id: string | null;
          restaurant_name: string | null;
          notification_type: string;
          type: string;
          menu_item_id: string | null;
          menu_item_name: string | null;
          old_price: number | null;
          new_price: number | null;
          change_percent: number | null;
          change_type: string | null;
          is_read: boolean;
          read_at: string | null;
          push_sent: boolean | null;
          push_sent_at: string | null;
          event_key: string | null;
          collapse_key: string | null;
          deep_link: string | null;
          image_url: string | null;
          template_key: string | null;
          template_params: Json | null;
          experiment_variant: string | null;
          priority: string | null;
          created_at: string;
          metadata: Json | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          restaurant_id?: string | null;
          restaurant_name?: string | null;
          notification_type: string;
          type: string;
          menu_item_id?: string | null;
          menu_item_name?: string | null;
          old_price?: number | null;
          new_price?: number | null;
          change_percent?: number | null;
          change_type?: string | null;
          is_read?: boolean;
          read_at?: string | null;
          push_sent?: boolean | null;
          push_sent_at?: string | null;
          event_key?: string | null;
          collapse_key?: string | null;
          deep_link?: string | null;
          image_url?: string | null;
          template_key?: string | null;
          template_params?: Json | null;
          experiment_variant?: string | null;
          priority?: string | null;
          created_at?: string;
          metadata?: Json | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          restaurant_id?: string | null;
          restaurant_name?: string | null;
          notification_type?: string;
          type?: string;
          menu_item_id?: string | null;
          menu_item_name?: string | null;
          old_price?: number | null;
          new_price?: number | null;
          change_percent?: number | null;
          change_type?: string | null;
          is_read?: boolean;
          read_at?: string | null;
          push_sent?: boolean | null;
          push_sent_at?: string | null;
          event_key?: string | null;
          collapse_key?: string | null;
          deep_link?: string | null;
          image_url?: string | null;
          template_key?: string | null;
          template_params?: Json | null;
          experiment_variant?: string | null;
          priority?: string | null;
          created_at?: string;
          metadata?: Json | null;
        };
        Relationships: [];
      };
      user_notification_preferences: {
        Row: {
          user_id: string;
          price_change_alerts: boolean | null;
          price_drop_alerts: boolean | null;
          price_drop_only: boolean | null;
          min_price_change_percent: number | null;
          favorite_spot_alerts: boolean | null;
          new_menu_alerts: boolean | null;
          new_restaurant_alerts: boolean | null;
          promotion_alerts: boolean | null;
          review_replies: boolean | null;
          order_status_alerts: boolean | null;
          allow_low_priority: boolean | null;
          allow_medium_priority: boolean | null;
          allow_high_priority: boolean | null;
          digest_mode: string | null;
          quiet_hours_start: string | null;
          quiet_hours_end: string | null;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          price_change_alerts?: boolean | null;
          price_drop_alerts?: boolean | null;
          price_drop_only?: boolean | null;
          min_price_change_percent?: number | null;
          favorite_spot_alerts?: boolean | null;
          new_menu_alerts?: boolean | null;
          new_restaurant_alerts?: boolean | null;
          promotion_alerts?: boolean | null;
          review_replies?: boolean | null;
          order_status_alerts?: boolean | null;
          allow_low_priority?: boolean | null;
          allow_medium_priority?: boolean | null;
          allow_high_priority?: boolean | null;
          digest_mode?: string | null;
          quiet_hours_start?: string | null;
          quiet_hours_end?: string | null;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          price_change_alerts?: boolean | null;
          price_drop_alerts?: boolean | null;
          price_drop_only?: boolean | null;
          min_price_change_percent?: number | null;
          favorite_spot_alerts?: boolean | null;
          new_menu_alerts?: boolean | null;
          new_restaurant_alerts?: boolean | null;
          promotion_alerts?: boolean | null;
          review_replies?: boolean | null;
          order_status_alerts?: boolean | null;
          allow_low_priority?: boolean | null;
          allow_medium_priority?: boolean | null;
          allow_high_priority?: boolean | null;
          digest_mode?: string | null;
          quiet_hours_start?: string | null;
          quiet_hours_end?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      user_push_tokens: {
        Row: {
          id: string;
          user_id: string;
          push_token: string;
          platform: "ios" | "android" | "web";
          is_active: boolean;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          push_token: string;
          platform: "ios" | "android" | "web";
          is_active?: boolean;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          push_token?: string;
          platform?: "ios" | "android" | "web";
          is_active?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      user_read_updates: {
        Row: {
          user_id: string;
          update_id: string;
          read_at: string;
        };
        Insert: {
          user_id: string;
          update_id: string;
          read_at?: string;
        };
        Update: {
          user_id?: string;
          update_id?: string;
          read_at?: string;
        };
        Relationships: [];
      };
      user_preferences: {
        Row: {
          user_id: string;
          food_categories: string[] | null;
          budget_ranges: string[] | null;
          dining_preferences: string[] | null;
          is_completed: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          food_categories?: string[] | null;
          budget_ranges?: string[] | null;
          dining_preferences?: string[] | null;
          is_completed?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          food_categories?: string[] | null;
          budget_ranges?: string[] | null;
          dining_preferences?: string[] | null;
          is_completed?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_preferences_user_id_fkey";
            columns: ["user_id"];
            referencedRelation: "users_profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      visit_feedback: {
        Row: {
          id: string;
          user_id: string;
          dining_spot_id: string;
          spot_type: string;
          enjoyed: boolean | null;
          visit_date: string | null;
          overall_rating: number | null;
          value_rating: number | null;
          service_rating: number | null;
          would_recommend: boolean | null;
          best_part: string | null;
          comment: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          dining_spot_id: string;
          spot_type: string;
          enjoyed?: boolean | null;
          visit_date?: string | null;
          overall_rating?: number | null;
          value_rating?: number | null;
          service_rating?: number | null;
          would_recommend?: boolean | null;
          best_part?: string | null;
          comment?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          dining_spot_id?: string;
          spot_type?: string;
          enjoyed?: boolean | null;
          visit_date?: string | null;
          overall_rating?: number | null;
          value_rating?: number | null;
          service_rating?: number | null;
          would_recommend?: boolean | null;
          best_part?: string | null;
          comment?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "visit_feedback_dining_spot_id_fkey";
            columns: ["dining_spot_id"];
            referencedRelation: "dining_spots";
            referencedColumns: ["id"];
          },
        ];
      };
      admin_audit_logs: {
        Row: {
          id: string;
          admin_user_id: string;
          action_type: string;
          target_type: string;
          target_id: string | null;
          old_values: Json | null;
          new_values: Json | null;
          notes: string | null;
          ip_address: string | null;
          user_agent: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          admin_user_id: string;
          action_type: string;
          target_type: string;
          target_id?: string | null;
          old_values?: Json | null;
          new_values?: Json | null;
          notes?: string | null;
          ip_address?: string | null;
          user_agent?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          admin_user_id?: string;
          action_type?: string;
          target_type?: string;
          target_id?: string | null;
          old_values?: Json | null;
          new_values?: Json | null;
          notes?: string | null;
          ip_address?: string | null;
          user_agent?: string | null;
          created_at?: string;
        };
        Relationships: [];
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
          user_avatar_url: string | null;
          reply_author_name: string | null;
          reply_author_avatar: string | null;
        };
        Relationships: [];
      };
      daily_sales_summary: {
        Row: {
          dining_spot_id: string | null;
          sale_date: string | null;
          total_transactions: number | null;
          total_revenue: string | number | null;
          total_items_sold: number | null;
          average_order_value: string | number | null;
        };
        Relationships: [];
      };
      top_selling_items: {
        Row: {
          dining_spot_id: string | null;
          sale_date: string | null;
          menu_item_id: string | null;
          menu_item_name: string | null;
          total_quantity: number | null;
          total_revenue: string | number | null;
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
      approve_restaurant_owner: {
        Args: {
          owner_uuid: string;
          admin_uuid: string;
        };
        Returns: undefined;
      };
      promote_user_to_admin: {
        Args: {
          target_user_id: string;
          admin_role: string;
          admin_permissions: Json;
        };
        Returns: Json;
      };
      remove_admin_privileges: {
        Args: {
          target_user_id: string;
        };
        Returns: Json;
      };
      update_admin_role: {
        Args: {
          target_user_id: string;
          new_role: string;
          new_permissions: Json;
        };
        Returns: Json;
      };
      increment_analytics_counter: {
        Args: {
          p_spot_id: string;
          p_date: string;
          p_field: string;
        };
        Returns: undefined;
      };
      delete_user: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      join_restaurant_team: {
        Args: {
          p_invite_code: string;
        };
        Returns: {
          success: boolean;
          restaurant_name?: string | null;
          error?: string | null;
        };
      };
      upsert_push_token: {
        Args: {
          p_user_id: string;
          p_push_token: string;
          p_platform: "ios" | "android" | "web";
          p_device_id: string | null;
        };
        Returns: string;
      };
      trigger_unsent_push_for_user: {
        Args: {
          p_user_id: string;
        };
        Returns: number;
      };
      log_notification_interaction: {
        Args: {
          p_user_id: string;
          p_notification_id: string | null;
          p_interaction_type: string;
          p_metadata: Json;
        };
        Returns: string;
      };
      update_pickup_order_owner_action: {
        Args: {
          p_order_id: string;
          p_owner_notes: string | null;
          p_status: string | null;
        };
        Returns: {
          success: boolean | null;
          message: string | null;
          updated_status: string | null;
          updated_owner_notes: string | null;
        }[];
      };
      create_pickup_order: {
        Args: {
          p_dining_spot_id: string;
          p_pickup_date: string;
          p_pickup_time: string;
          p_notes: string | null;
          p_items: Json;
        };
        Returns: {
          success: boolean | null;
          message: string | null;
          pickup_order_id: string | null;
        }[];
      };
      cancel_my_pickup_order: {
        Args: {
          p_order_id: string;
        };
        Returns: {
          success: boolean | null;
          message: string | null;
          updated_status: string | null;
        }[];
      };
      get_personalized_recommendations: {
        Args: {
          user_id_input: string;
          limit_count: number;
        };
        Returns: {
          id: string;
          name: string;
          description: string | null;
          address: string | null;
          longitude: number;
          latitude: number;
          min_price: number | null;
          max_price: number | null;
          average_rating: number;
          total_reviews: number;
          created_at: string;
          updated_at: string;
        }[];
      };
      get_nearby_dining_spots: {
        Args: {
          user_latitude: number;
          user_longitude: number;
          radius_miles: number;
          result_limit: number;
        };
        Returns: {
          id: string;
          name: string;
          description: string | null;
          address: string | null;
          longitude: number;
          latitude: number;
          min_price: number | null;
          max_price: number | null;
          average_rating: number;
          total_reviews: number;
          created_at: string;
          updated_at: string;
          distance_miles: number;
        }[];
      };
      approve_restaurant_submission: {
        Args: {
          submission_uuid: string;
          admin_uuid: string;
        };
        Returns: Json;
      };
      create_user_notification_event: {
        Args: {
          p_user_id: string;
          p_notification_type: string;
          p_title: string;
          p_body: string;
          p_priority: string;
          p_event_key: string;
          p_collapse_key: string;
          p_metadata: Json;
          p_restaurant_id: string | null;
          p_restaurant_name: string | null;
          p_deep_link: string | null;
        };
        Returns: string | null;
      };
      get_hourly_sales: {
        Args: {
          p_dining_spot_id: string;
          p_date: string;
        };
        Returns: {
          hour: number;
          transaction_count: number;
          revenue: string | number;
        }[];
      };
      get_school_email_status: {
        Args: Record<PropertyKey, never>;
        Returns: {
          auth_email: string | null;
          auth_email_confirmed: boolean | null;
          auth_email_is_bulsu: boolean | null;
          linked_school_email: string | null;
          linked_school_email_verified_at: string | null;
          school_email_pending: boolean | null;
          can_place_pickup_order: boolean | null;
        }[];
      };
      start_school_email_verification: {
        Args: {
          p_school_email: string;
        };
        Returns: {
          success: boolean | null;
          message: string | null;
          expires_at: string | null;
          dev_code: string | null;
        }[];
      };
      confirm_school_email_verification: {
        Args: {
          p_code: string;
        };
        Returns: {
          success: boolean | null;
          message: string | null;
          verified_at: string | null;
        }[];
      };
      unlink_school_email_verification: {
        Args: Record<PropertyKey, never>;
        Returns: {
          success: boolean | null;
          message: string | null;
        }[];
      };
      search_items_by_budget_cursor: {
        Args: {
          max_budget: number;
          limit_count: number;
          include_services: boolean;
          cursor_score: number | null;
          cursor_id: string | null;
        };
        Returns: Json[];
      };
      search_items_by_budget: {
        Args: {
          max_budget: number;
          limit_count: number;
          include_services: boolean;
        };
        Returns: Json[];
      };
      search_with_menu_items_cursor: {
        Args: {
          search_query: string;
          max_budget: number | null;
          limit_count: number;
          active_layer_mode: string;
          cursor_score: number | null;
          cursor_id: string | null;
        };
        Returns: Json[];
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
