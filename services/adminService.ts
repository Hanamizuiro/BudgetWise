import { logger } from "@/utils/logger";
import { isOnline } from "./networkDetector";
import {
  clearDiningSpotsCache,
  clearRecommendationsCache,
} from "./offlineCache";
import { supabase } from "./supabase";

// Network check helper - throws if offline
const requireOnline = (operation: string) => {
  if (!isOnline()) {
    throw new Error(
      `Cannot ${operation} while offline. Please check your connection.`
    );
  }
};

// ============================================================================
// Admin User Types
// ============================================================================

export type AdminRole = "super_admin" | "admin" | "moderator";

export type AdminUser = {
  id: string;
  user_id: string;
  role: AdminRole;
  permissions: {
    can_approve_owners: boolean;
    can_approve_submissions: boolean;
    can_edit_dining_spots: boolean;
    can_delete_content: boolean;
    can_manage_admins?: boolean;
  };
  created_at: string;
  updated_at: string;
};

export type RestaurantOwner = {
  id: string;
  user_id: string;
  business_name: string;
  owner_name: string;
  phone: string;
  email: string;
  business_permit_url: string | null;
  valid_id_url: string | null;
  verification_status: "pending" | "approved" | "rejected";
  verified_at: string | null;
  verified_by: string | null;
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
};

export type RestaurantSubmission = {
  id: string;
  owner_id: string;
  name: string;
  description: string | null;
  address: string;
  latitude: number;
  longitude: number;
  price_range: number;
  food_category: string | null;
  image_url: string | null;
  logo_image: string | null;
  phone: string | null;
  website: string | null;
  foodpanda_url: string | null;
  hours: string | null;
  submission_status: "pending" | "approved" | "rejected" | "changes_requested";
  reviewed_at: string | null;
  reviewed_by: string | null;
  admin_notes: string | null;
  rejection_reason: string | null;
  dining_spot_id: string | null;
  created_at: string;
  updated_at: string;
};

export type DashboardStats = {
  total_dining_spots: number;
  total_users: number;
  total_reviews: number;
  pending_submissions: number;
  total_submissions: number;
  approved_submissions: number;
  rejected_submissions: number;
};

// ============================================================================
// Admin Check Functions
// ============================================================================

export const checkIsAdmin = async (userId: string): Promise<boolean> => {
  try {
    // Use maybeSingle() instead of single() to avoid errors when no record exists
    const { data, error } = await supabase
      .from("admin_users")
      .select("id")
      .eq("user_id", userId)
      .maybeSingle();

    if (error) {
      logger.error("[AdminService] Error checking admin status:", error);
      return false;
    }

    // Return true only if data exists
    return data !== null;
  } catch (error) {
    logger.error(
      "[AdminService] Unexpected error checking admin status:",
      error
    );
    return false;
  }
};

export const getAdminUser = async (
  userId: string
): Promise<AdminUser | null> => {
  const { data, error } = await supabase
    .from("admin_users")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    logger.error("[Admin] Error fetching admin user:", error);
    return null;
  }

  return data;
};

// ============================================================================
// Dashboard Stats
// ============================================================================

export const getDashboardStats = async (): Promise<DashboardStats | null> => {
  try {
    // Get dining spots count
    const { count: spotsCount } = await supabase
      .from("dining_spots")
      .select("*", { count: "exact", head: true });

    // Get users count from users_profiles table
    const { count: usersCount } = await supabase
      .from("users_profiles")
      .select("*", { count: "exact", head: true });

    // Get reviews count
    const { count: reviewsCount } = await supabase
      .from("reviews")
      .select("*", { count: "exact", head: true });

    // Get submissions stats
    const { count: pendingSubmissions } = await supabase
      .from("restaurant_submissions")
      .select("*", { count: "exact", head: true })
      .eq("submission_status", "pending");

    const { count: totalSubmissions } = await supabase
      .from("restaurant_submissions")
      .select("*", { count: "exact", head: true });

    const { count: approvedSubmissions } = await supabase
      .from("restaurant_submissions")
      .select("*", { count: "exact", head: true })
      .eq("submission_status", "approved");

    const { count: rejectedSubmissions } = await supabase
      .from("restaurant_submissions")
      .select("*", { count: "exact", head: true })
      .eq("submission_status", "rejected");

    return {
      total_dining_spots: spotsCount || 0,
      total_users: usersCount || 0,
      total_reviews: reviewsCount || 0,
      pending_submissions: pendingSubmissions || 0,
      total_submissions: totalSubmissions || 0,
      approved_submissions: approvedSubmissions || 0,
      rejected_submissions: rejectedSubmissions || 0,
    };
  } catch (error) {
    logger.error("[Admin] Error fetching dashboard stats:", error);
    return null;
  }
};

// ============================================================================
// Restaurant Owners Management
// ============================================================================

// Type for dining spots with owner info (for admin management)
export type DiningSpotWithOwner = {
  id: string;
  name: string;
  description: string | null;
  address: string | null;
  latitude: number;
  longitude: number;
  price_range: number | null;
  food_category: string | null;
  image_url: string | null;
  phone: string | null;
  website: string | null;
  owner_id: string | null;
  is_visible: boolean;
  created_at: string;
  owner_info?: {
    id: string;
    business_name: string;
    owner_name: string;
    email: string;
  } | null;
};

// Get all dining spots with owner info for admin management
export const getDiningSpotsWithOwners = async (): Promise<
  DiningSpotWithOwner[]
> => {
  // Fetch dining spots first
  const { data: spotsData, error: spotsError } = await supabase
    .from("dining_spots")
    .select(
      `
      id,
      name,
      description,
      address,
      latitude,
      longitude,
      price_range,
      food_category,
      image_url,
      phone,
      website,
      owner_id,
      is_visible,
      created_at
    `
    )
    .order("name", { ascending: true });

  if (spotsError) {
    logger.error("[Admin] Error fetching dining spots:", spotsError);
    return [];
  }

  const spots = spotsData || [];

  // Get unique owner IDs (filtering out nulls)
  // Note: owner_id is actually user_id (auth.users.id), not restaurant_owners.id
  const ownerUserIds = [
    ...new Set(spots.map((s) => s.owner_id).filter(Boolean)),
  ] as string[];

  // Fetch owner info by user_id if there are any owner IDs
  let ownersMap: Record<
    string,
    { id: string; business_name: string; owner_name: string; email: string }
  > = {};

  if (ownerUserIds.length > 0) {
    // Look up by user_id since owner_id contains user_id
    const { data: ownersData, error: ownersError } = await supabase
      .from("restaurant_owners")
      .select("id, user_id, business_name, owner_name, email")
      .in("user_id", ownerUserIds);

    if (ownersError) {
      logger.warn(
        "[Admin] Error fetching owners (continuing without owner info):",
        ownersError
      );
    } else {
      // Create a map keyed by user_id for quick lookup
      ownersMap = (ownersData || []).reduce(
        (acc, owner) => {
          acc[owner.user_id] = owner;
          return acc;
        },
        {} as typeof ownersMap
      );
    }
  }

  // Combine spots with owner info (lookup by owner_id which is the user_id)
  return spots.map((spot) => ({
    ...spot,
    owner_info: spot.owner_id ? ownersMap[spot.owner_id] || null : null,
  }));
};

export const getPendingOwners = async (): Promise<RestaurantOwner[]> => {
  const { data, error } = await supabase
    .from("restaurant_owners")
    .select("*")
    .eq("verification_status", "pending")
    .order("created_at", { ascending: false });

  if (error) {
    logger.error("[Admin] Error fetching pending owners:", error);
    return [];
  }

  return data || [];
};

export const getAllOwners = async (): Promise<RestaurantOwner[]> => {
  const { data, error } = await supabase
    .from("restaurant_owners")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    logger.error("[Admin] Error fetching all owners:", error);
    return [];
  }

  return data || [];
};

// Get approved owners for assignment dropdown
export const getApprovedOwnersForAssignment = async (): Promise<
  Array<{
    id: string;
    user_id: string;
    business_name: string | null;
    owner_name: string | null;
    email: string | null;
  }>
> => {
  const { data, error } = await supabase
    .from("restaurant_owners")
    .select("id, user_id, business_name, owner_name, email")
    .eq("verification_status", "approved")
    .order("business_name", { ascending: true });

  if (error) {
    logger.error("[Admin] Error fetching approved owners:", error);
    return [];
  }

  return data || [];
};

// Get all users from users_profiles for owner assignment (Option A)
export const getAllUsersForOwnerAssignment = async (): Promise<
  Array<{
    id: string; // This is the user_id from users_profiles
    full_name: string | null;
    email: string | null;
    restaurant_owner_id: string | null; // If they already have a restaurant_owner record
  }>
> => {
  // First get all users_profiles
  const { data: profiles, error: profilesError } = await supabase
    .from("users_profiles")
    .select("id, full_name, email")
    .order("full_name", { ascending: true });

  if (profilesError) {
    logger.error("[Admin] Error fetching profiles:", profilesError);
    return [];
  }

  if (!profiles || profiles.length === 0) {
    return [];
  }

  // Get all restaurant_owners to map user_id to owner_id
  const { data: owners, error: ownersError } = await supabase
    .from("restaurant_owners")
    .select("id, user_id");

  if (ownersError) {
    logger.warn("[Admin] Error fetching restaurant_owners:", ownersError);
  }

  // Create a map of user_id to restaurant_owner_id
  const ownerMap = new Map<string, string>();
  (owners || []).forEach((owner) => {
    ownerMap.set(owner.user_id, owner.id);
  });

  // Combine the data
  return profiles.map((profile) => ({
    id: profile.id,
    full_name: profile.full_name,
    email: profile.email,
    restaurant_owner_id: ownerMap.get(profile.id) || null,
  }));
};

// Assign a user as owner of a dining spot
// Note: dining_spots.owner_id references auth.users(id), so we use userId directly
export const assignUserAsOwner = async (
  diningSpotId: string,
  userId: string
): Promise<{ success: boolean; error?: string }> => {
  try {
    requireOnline("assign user as owner");

    // Get the dining spot name to use as business_name
    const { data: diningSpot } = await supabase
      .from("dining_spots")
      .select("name")
      .eq("id", diningSpotId)
      .single();

    // Ensure user has a restaurant_owner record (for owner dashboard access)
    const { data: existingOwner, error: checkError } = await supabase
      .from("restaurant_owners")
      .select("id, owner_name")
      .eq("user_id", userId)
      .maybeSingle();

    if (checkError) {
      logger.error("[Admin] Error checking existing owner:", checkError);
      // Continue anyway - we'll still assign the user
    }

    // Get user profile info
    const { data: profile } = await supabase
      .from("users_profiles")
      .select("full_name, email")
      .eq("id", userId)
      .single();

    // If no restaurant_owner record exists, create one
    if (!existingOwner) {
      // Create new restaurant_owner record with auto-approved status
      const { error: createError } = await supabase
        .from("restaurant_owners")
        .insert({
          user_id: userId,
          business_name: diningSpot?.name || "Assigned Store",
          owner_name: profile?.full_name || "Unknown",
          email: profile?.email || "",
          phone: "",
          verification_status: "approved",
          verified_at: new Date().toISOString(),
        });

      if (createError) {
        logger.warn(
          "[Admin] Error creating restaurant_owner (non-fatal):",
          createError
        );
        // Continue - we can still assign the user as owner
      }
    } else {
      // Update existing owner record with new business name and ensure owner_name is set
      await supabase
        .from("restaurant_owners")
        .update({
          business_name: diningSpot?.name || "Assigned Store",
          owner_name:
            profile?.full_name || existingOwner.owner_name || "Unknown",
          verification_status: "approved",
          verified_at: new Date().toISOString(),
        })
        .eq("id", existingOwner.id);
    }

    // Update the dining spot with the user's ID directly (not restaurant_owner.id)
    logger.log(
      "[Admin] Updating dining_spot",
      diningSpotId,
      "with owner_id:",
      userId
    );
    const { error: updateError, data: updateData } = await supabase
      .from("dining_spots")
      .update({
        owner_id: userId, // Use userId directly since FK references auth.users
        updated_at: new Date().toISOString(),
      })
      .eq("id", diningSpotId)
      .select("id, name, owner_id");

    logger.log("[Admin] Update result:", {
      updateData,
      updateError: updateError?.message,
    });

    if (updateError) {
      logger.error("[Admin] Error updating dining spot owner:", updateError);
      return { success: false, error: "Failed to update dining spot" };
    }

    // Clear caches
    clearDiningSpotsCache();
    clearRecommendationsCache();

    return { success: true };
  } catch (error) {
    logger.error("[Admin] Error in assignUserAsOwner:", error);
    return { success: false, error: "An unexpected error occurred" };
  }
};

export const approveRestaurantOwner = async (
  ownerId: string,
  adminUserId: string
): Promise<boolean> => {
  try {
    requireOnline("approve restaurant owner");

    const { error } = await supabase.rpc("approve_restaurant_owner", {
      owner_uuid: ownerId,
      admin_uuid: adminUserId,
    });

    if (error) {
      logger.error("[Admin] Error approving owner:", error);
      return false;
    }

    return true;
  } catch (error) {
    logger.error("[Admin] Error in approveRestaurantOwner:", error);
    return false;
  }
};

export const rejectRestaurantOwner = async (
  ownerId: string,
  reason: string
): Promise<boolean> => {
  requireOnline("reject restaurant owner");

  const { error } = await supabase
    .from("restaurant_owners")
    .update({
      verification_status: "rejected",
      rejection_reason: reason,
      updated_at: new Date().toISOString(),
    })
    .eq("id", ownerId);

  if (error) {
    logger.error("[Admin] Error rejecting owner:", error);
    return false;
  }

  return true;
};

// ============================================================================
// Restaurant Submissions Management
// ============================================================================

export const getPendingSubmissions = async (): Promise<
  RestaurantSubmission[]
> => {
  const { data, error } = await supabase
    .from("restaurant_submissions")
    .select("*")
    .eq("submission_status", "pending")
    .order("created_at", { ascending: false });

  if (error) {
    logger.error("[Admin] Error fetching pending submissions:", error);
    return [];
  }

  return data || [];
};

export const getAllSubmissions = async (): Promise<RestaurantSubmission[]> => {
  const { data, error } = await supabase
    .from("restaurant_submissions")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    logger.error("[Admin] Error fetching all submissions:", error);
    return [];
  }

  return data || [];
};

export const approveRestaurantSubmission = async (
  submissionId: string,
  adminUserId: string
): Promise<string | null> => {
  try {
    requireOnline("approve restaurant submission");

    // Step 1: Get the submission details
    const { data: submission, error: fetchError } = await supabase
      .from("restaurant_submissions")
      .select(
        `
                *,
                restaurant_owners!inner (
                    id,
                    user_id
                )
            `
      )
      .eq("id", submissionId)
      .single();

    if (fetchError || !submission) {
      logger.error("[Admin] Error fetching submission:", fetchError);
      return null;
    }

    // Type the submission with owner details
    type SubmissionWithOwner = typeof submission & {
      restaurant_owners: { id: string; user_id: string };
    };

    // Get the actual user_id from restaurant_owners (not the owner record id)
    const userId = (submission as SubmissionWithOwner).restaurant_owners
      ?.user_id;

    // Step 2: Create the dining spot with the correct owner_id (user_id)
    const { data: diningSpot, error: createError } = await supabase
      .from("dining_spots")
      .insert({
        name: submission.name,
        description: submission.description,
        address: submission.address,
        latitude: submission.latitude,
        longitude: submission.longitude,
        price_range: submission.price_range,
        food_category: submission.food_category,
        image_url: submission.image_url,
        logo_image: submission.logo_image,
        phone: submission.phone,
        website: submission.website,
        foodpanda_url: submission.foodpanda_url,
        hours: submission.hours,
        owner_id: userId, // Use user_id, not restaurant_owner.id
        is_visible: true,
      })
      .select("id")
      .single();

    if (createError || !diningSpot) {
      logger.error("[Admin] Error creating dining spot:", createError);
      return null;
    }

    // Step 3: Update the submission status
    const { error: updateError } = await supabase
      .from("restaurant_submissions")
      .update({
        submission_status: "approved",
        dining_spot_id: diningSpot.id,
        reviewed_at: new Date().toISOString(),
        reviewed_by: adminUserId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", submissionId);

    if (updateError) {
      logger.error("[Admin] Error updating submission status:", updateError);
      // Rollback: delete the created dining spot
      await supabase.from("dining_spots").delete().eq("id", diningSpot.id);
      return null;
    }

    // Step 4: Log the audit action (ignore errors)
    try {
      await supabase.from("admin_audit_logs").insert({
        admin_user_id: adminUserId,
        action_type: "approve_submission",
        target_type: "restaurant_submission",
        target_id: submissionId,
        new_values: { dining_spot_id: diningSpot.id },
        notes: `Approved submission and created dining spot: ${submission.name}`,
      });
    } catch {
      // Ignore audit log errors
    }

    return diningSpot.id;
  } catch (error) {
    logger.error("[Admin] Error in approveRestaurantSubmission:", error);
    return null;
  }
};

export const rejectRestaurantSubmission = async (
  submissionId: string,
  reason: string
): Promise<boolean> => {
  requireOnline("reject restaurant submission");

  const { error } = await supabase
    .from("restaurant_submissions")
    .update({
      submission_status: "rejected",
      rejection_reason: reason,
      reviewed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", submissionId);

  if (error) {
    logger.error("[Admin] Error rejecting submission:", error);
    return false;
  }

  return true;
};

// ============================================================================
// Dining Spots Management (CRUD)
// ============================================================================

export const createDiningSpot = async (spot: {
  name: string;
  description: string | null;
  address: string;
  latitude: number;
  longitude: number;
  price_range: number;
  food_category: string | null;
  image_url: string | null;
  logo_image: string | null;
  phone: string | null;
  website: string | null;
  foodpanda_url: string | null;
  hours: string | null;
}): Promise<string | null> => {
  requireOnline("create dining spot");

  const { data, error } = await supabase
    .from("dining_spots")
    .insert(spot)
    .select("id")
    .single();

  if (error) {
    logger.error("[Admin] Error creating dining spot:", error);
    return null;
  }

  // Clear caches to force fresh data on next load
  clearDiningSpotsCache();
  clearRecommendationsCache();

  return data?.id || null;
};

export const updateDiningSpot = async (
  spotId: string,
  updates: Partial<{
    name: string;
    description: string | null;
    address: string;
    latitude: number;
    longitude: number;
    price_range: number;
    food_category: string | null;
    image_url: string | null;
    logo_image: string | null;
    phone: string | null;
    website: string | null;
    foodpanda_url: string | null;
    hours: string | null;
    owner_id: string | null;
  }>
): Promise<boolean> => {
  requireOnline("update dining spot");

  const { error } = await supabase
    .from("dining_spots")
    .update({
      ...updates,
      updated_at: new Date().toISOString(),
    })
    .eq("id", spotId);

  if (error) {
    logger.error("[Admin] Error updating dining spot:", error);
    return false;
  }

  // Clear caches to force fresh data on next load
  clearDiningSpotsCache();
  clearRecommendationsCache();

  return true;
};

export const deleteDiningSpot = async (spotId: string): Promise<boolean> => {
  requireOnline("delete dining spot");

  const { error } = await supabase
    .from("dining_spots")
    .delete()
    .eq("id", spotId);

  if (error) {
    logger.error("[Admin] Error deleting dining spot:", error);
    return false;
  }

  // Clear caches to force fresh data on next load
  clearDiningSpotsCache();
  clearRecommendationsCache();

  return true;
};

// ============================================================================
// Audit Log
// ============================================================================

export const getAuditLogs = async (limit: number = 50) => {
  const { data, error } = await supabase
    .from("admin_audit_log")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    logger.error("[Admin] Error fetching audit logs:", error);
    return [];
  }

  return data || [];
};

// ============================================================================
// Admin User Management
// ============================================================================

export type UserWithAdminStatus = {
  id: string;
  full_name: string | null;
  email: string | null;
  is_admin: boolean;
  admin_role?: AdminRole;
  admin_created_at?: string;
};

// Get all users with their admin status
export const getAllUsersWithAdminStatus = async (): Promise<
  UserWithAdminStatus[]
> => {
  try {
    if (!isOnline()) {
      logger.warn("[Admin] Cannot fetch users while offline");
      return [];
    }

    // Get all users from users_profiles
    const { data: profiles, error: profilesError } = await supabase
      .from("users_profiles")
      .select("id, full_name, email")
      .order("full_name", { ascending: true });

    if (profilesError) {
      logger.error("[Admin] Error fetching profiles:", profilesError);
      return [];
    }

    if (!profiles || profiles.length === 0) {
      return [];
    }

    // Get all admin users
    const { data: admins, error: adminsError } = await supabase
      .from("admin_users")
      .select("user_id, role, created_at");

    if (adminsError) {
      logger.error("[Admin] Error fetching admin_users:", adminsError);
      // Don't return empty - this would make all users appear as non-admins
      // Instead, throw to let caller handle the error
      throw new Error(`Failed to fetch admin status: ${adminsError.message}`);
    }

    logger.log(
      "[Admin] Fetched admin users:",
      admins?.length || 0,
      "admins found"
    );

    // Create a map of user_id to admin info
    const adminMap = new Map<string, { role: AdminRole; created_at: string }>();
    (admins || []).forEach((admin) => {
      adminMap.set(admin.user_id, {
        role: admin.role,
        created_at: admin.created_at,
      });
      logger.log("[Admin] Admin user mapped:", admin.user_id, admin.role);
    });

    // Combine the data
    return profiles.map((profile) => {
      const adminInfo = adminMap.get(profile.id);
      return {
        id: profile.id,
        full_name: profile.full_name,
        email: profile.email,
        is_admin: !!adminInfo,
        admin_role: adminInfo?.role,
        admin_created_at: adminInfo?.created_at,
      };
    });
  } catch (error) {
    logger.error("[Admin] Error in getAllUsersWithAdminStatus:", error);
    return [];
  }
};

// Promote a user to admin using RPC function (bypasses RLS)
export const promoteUserToAdmin = async (
  userId: string,
  role: AdminRole = "admin"
): Promise<{ success: boolean; error?: string }> => {
  try {
    requireOnline("promote user to admin");

    // Define permissions based on role
    const permissions = {
      can_approve_owners: true,
      can_approve_submissions: true,
      can_edit_dining_spots: true,
      can_delete_content: role === "super_admin" || role === "admin",
      can_manage_admins: role === "super_admin",
    };

    // Use RPC function to bypass RLS
    const { data, error } = await supabase.rpc("promote_user_to_admin", {
      target_user_id: userId,
      admin_role: role,
      admin_permissions: permissions,
    });

    if (error) {
      logger.error("[Admin] Error promoting user to admin:", error);
      return { success: false, error: error.message };
    }

    // RPC returns a JSONB object with success/error
    if (data && typeof data === "object") {
      if (data.success) {
        logger.info(`[Admin] User ${userId} promoted to ${role}`);
        return { success: true };
      } else {
        return {
          success: false,
          error: data.error || "Failed to promote user",
        };
      }
    }

    logger.info(`[Admin] User ${userId} promoted to ${role}`);
    return { success: true };
  } catch (error) {
    logger.error("[Admin] Unexpected error promoting user to admin:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
};

// Remove admin privileges from a user using RPC function (bypasses RLS)
export const removeAdminPrivileges = async (
  userId: string
): Promise<{ success: boolean; error?: string }> => {
  try {
    requireOnline("remove admin privileges");

    // Use RPC function to bypass RLS
    const { data, error } = await supabase.rpc("remove_admin_privileges", {
      target_user_id: userId,
    });

    if (error) {
      logger.error("[Admin] Error removing admin privileges:", error);
      return { success: false, error: error.message };
    }

    // RPC returns a JSONB object with success/error
    if (data && typeof data === "object") {
      if (data.success) {
        logger.info(`[Admin] Admin privileges removed from user ${userId}`);
        return { success: true };
      } else {
        return {
          success: false,
          error: data.error || "Failed to remove admin privileges",
        };
      }
    }

    logger.info(`[Admin] Admin privileges removed from user ${userId}`);
    return { success: true };
  } catch (error) {
    logger.error("[Admin] Unexpected error removing admin privileges:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
};

// Update admin role using RPC function (bypasses RLS)
export const updateAdminRole = async (
  userId: string,
  newRole: AdminRole
): Promise<{ success: boolean; error?: string }> => {
  try {
    requireOnline("update admin role");

    // Define permissions based on role
    const permissions = {
      can_approve_owners: true,
      can_approve_submissions: true,
      can_edit_dining_spots: true,
      can_delete_content: newRole === "super_admin" || newRole === "admin",
      can_manage_admins: newRole === "super_admin",
    };

    // Use RPC function to bypass RLS
    const { data, error } = await supabase.rpc("update_admin_role", {
      target_user_id: userId,
      new_role: newRole,
      new_permissions: permissions,
    });

    if (error) {
      logger.error("[Admin] Error updating admin role:", error);
      return { success: false, error: error.message };
    }

    // RPC returns a JSONB object with success/error
    if (data && typeof data === "object") {
      if (data.success) {
        logger.info(`[Admin] Updated user ${userId} role to ${newRole}`);
        return { success: true };
      } else {
        return {
          success: false,
          error: data.error || "Failed to update admin role",
        };
      }
    }

    logger.info(`[Admin] Updated user ${userId} role to ${newRole}`);
    return { success: true };
  } catch (error) {
    logger.error("[Admin] Unexpected error updating admin role:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
};
