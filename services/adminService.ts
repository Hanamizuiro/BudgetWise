import { logger } from "@/utils/logger";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  normalizePhilippinePhone,
  sanitizeInput,
  validateBusinessHours,
} from "@/utils/validation";
import { isOnline } from "./networkDetector";
import {
  clearCampusServicesCache,
  clearDiningSpotsCache,
  clearRecommendationsCache,
  syncQueue,
} from "./offlineCache";
import {
  invalidateCampusServiceCaches,
  invalidateDiningSpotCaches,
  invalidateOwnedRestaurantsCache,
} from "./restaurantService";
import { supabase } from "./supabase";

// ============================================================================
// Campus Services Management
// ============================================================================

import { CampusServiceCategory } from "@/types";

// Network check helper - throws if offline
const requireOnline = (operation: string) => {
  if (!isOnline()) {
    throw new Error(
      `Cannot ${operation} while offline. Please check your connection.`,
    );
  }
};

const SERVICE_ITEMS_CACHE_PREFIX = "@budgetwise_cache_service_items_";

const buildServiceItemsCacheKey = (campusServiceId: string) =>
  `${SERVICE_ITEMS_CACHE_PREFIX}${campusServiceId}`;

const isLikelyNetworkErrorMessage = (message: string): boolean => {
  const normalized = message.toLowerCase();
  return (
    normalized.includes("network request failed") ||
    normalized.includes("failed to fetch") ||
    normalized.includes("networkerror") ||
    normalized.includes("timeout") ||
    normalized.includes("timed out") ||
    normalized.includes("connection") ||
    normalized.includes("offline")
  );
};

const DEFAULT_ADMIN_PERMISSIONS = {
  can_approve_owners: true,
  can_approve_submissions: true,
  can_edit_dining_spots: true,
  can_delete_content: true,
  can_manage_admins: true,
} satisfies AdminPermissions;

const parseRpcResult = (value: unknown): RpcResult | null => {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  const candidate = value as Record<string, unknown>;
  return {
    success:
      typeof candidate.success === "boolean" ? candidate.success : undefined,
    error: typeof candidate.error === "string" ? candidate.error : undefined,
    dining_spot_id:
      typeof candidate.dining_spot_id === "string"
        ? candidate.dining_spot_id
        : undefined,
  };
};

// ============================================================================
// Admin User Types
// ============================================================================

export type AdminRole = "super_admin";

export type AdminUser = {
  id: string;
  user_id: string;
  role: AdminRole | string;
  permissions: {
    can_approve_owners: boolean;
    can_approve_submissions: boolean;
    can_edit_dining_spots: boolean;
    can_delete_content: boolean;
    can_manage_admins: boolean;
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
  verification_documents?: string[] | null;
  business_permit_url?: string | null;
  valid_id_url?: string | null;
  verification_status: "pending" | "approved" | "rejected";
  verified_at?: string | null;
  verified_by?: string | null;
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
};

type AdminPermissions = AdminUser["permissions"];

export type RestaurantSubmission = {
  id: string;
  owner_id: string;
  name: string;
  description: string | null;
  address: string;
  latitude: number;
  longitude: number;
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

export type AdminAuditLogEntry = {
  id: string;
  admin_user_id: string;
  action_type: string;
  target_type: string;
  target_id: string | null;
  old_values: Record<string, unknown> | null;
  new_values: Record<string, unknown> | null;
  notes: string | null;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
};

export type SubmissionApprovalResult = {
  success: boolean;
  diningSpotId?: string;
  error?: string;
};

type RpcResult = {
  success?: boolean;
  error?: string;
  dining_spot_id?: string;
};

type UserProfileLookup = {
  id: string;
  full_name: string | null;
  email: string | null;
};

type _ProfilesClient = typeof supabase & {
  from: (table: "users_profiles") => {
    select: (
      columns: string,
      options?: { count?: "exact"; head?: boolean },
    ) => {
      order: (
        column: string,
        options?: { ascending?: boolean },
      ) => Promise<{
        data: UserProfileLookup[] | null;
        error: { message: string } | null;
        count?: number | null;
      }>;
      in: (
        column: string,
        values: string[],
      ) => Promise<{
        data: UserProfileLookup[] | null;
        error: { message: string } | null;
      }>;
      eq: (
        column: string,
        value: string,
      ) => {
        maybeSingle: () => Promise<{
          data: UserProfileLookup | null;
          error: { message: string } | null;
          count?: number | null;
        }>;
      };
    };
  };
};

type _AdminUsersClient = typeof supabase & {
  from: (table: "admin_users") => {
    select: (columns: string) => {
      eq: (
        column: string,
        value: string,
      ) => {
        maybeSingle: () => Promise<{
          data: AdminUser | null;
          error: { message: string } | null;
        }>;
      };
    } & Promise<{
      data: Pick<AdminUser, "user_id" | "role" | "created_at">[] | null;
      error: { message: string } | null;
    }>;
  };
};

type RestaurantSubmissionRow = RestaurantSubmission & {
  restaurant_owners?: { id: string; user_id: string } | null;
};

type DiningSpotInsertPayload = {
  name: string;
  description: string | null;
  address: string;
  latitude: number;
  longitude: number;
  food_category: string | null;
  image_url: string | null;
  logo_image: string | null;
  phone: string | null;
  website: string | null;
  foodpanda_url: string | null;
  hours: string | null;
  owner_id: string | null;
  is_visible: boolean;
};

type _RestaurantSubmissionsClient = typeof supabase & {
  from: (table: "restaurant_submissions") => {
    select: (
      columns: string,
      options?: { count?: "exact"; head?: boolean },
    ) => {
      eq: (
        column: string,
        value: string,
      ) => {
        order: (
          column: string,
          options?: { ascending?: boolean },
        ) => Promise<{
          data: RestaurantSubmissionRow[] | null;
          error: { message: string } | null;
          count?: number | null;
        }>;
        maybeSingle: () => Promise<{
          data: RestaurantSubmissionRow | null;
          error: { message: string } | null;
        }>;
      };
      order: (
        column: string,
        options?: { ascending?: boolean },
      ) => Promise<{
        data: RestaurantSubmissionRow[] | null;
        error: { message: string } | null;
      }>;
    };
    update: (values: Partial<RestaurantSubmission>) => {
      eq: (
        column: string,
        value: string,
      ) => Promise<{
        error: { message: string } | null;
      }>;
    };
  };
};

type SalesTransactionRow = {
  id?: string;
  dining_spot_id: string;
  total_amount: string;
  items_count: number;
  created_at: string;
};

type _SalesTransactionsClient = typeof supabase & {
  from: (table: "sales_transactions") => {
    select: (columns: string) => {
      gte: (
        column: string,
        value: string,
      ) => {
        lte: (
          column: string,
          value: string,
        ) => {
          order?: (
            column: string,
            options?: { ascending?: boolean },
          ) => Promise<{
            data: SalesTransactionRow[] | null;
            error: { message: string } | null;
          }>;
        } & Promise<{
          data: SalesTransactionRow[] | null;
          error: { message: string } | null;
        }>;
      };
    };
  };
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
      error,
    );
    return false;
  }
};

export const getAdminUser = async (
  userId: string,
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

  if (!data) return null;

  return {
    ...data,
    role: (data.role as AdminRole) || "super_admin",
    permissions:
      data.permissions &&
      typeof data.permissions === "object" &&
      !Array.isArray(data.permissions)
        ? ({
            ...DEFAULT_ADMIN_PERMISSIONS,
            ...(data.permissions as Partial<AdminPermissions>),
          } as AdminPermissions)
        : DEFAULT_ADMIN_PERMISSIONS,
  };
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
  food_category: string | null;
  image_url: string | null;
  phone: string | null;
  website: string | null;
  accepts_gcash?: boolean;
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

export type ExistingDiningSpotMatch = {
  id: string;
  name: string;
  address: string | null;
  latitude: number;
  longitude: number;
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
      food_category,
      image_url,
      phone,
      website,
      accepts_gcash,
      owner_id,
      is_visible,
      created_at
    `,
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
        ownersError,
      );
    } else {
      // Create a map keyed by user_id for quick lookup
      ownersMap = (ownersData || []).reduce(
        (acc, owner) => {
          acc[owner.user_id] = owner;
          return acc;
        },
        {} as typeof ownersMap,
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
  {
    id: string;
    user_id: string;
    business_name: string | null;
    owner_name: string | null;
    email: string | null;
  }[]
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
  {
    id: string; // This is the user_id from users_profiles
    full_name: string | null;
    email: string | null;
    restaurant_owner_id: string | null; // If they already have a restaurant_owner record
  }[]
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
  userId: string,
): Promise<{ success: boolean; error?: string }> => {
  try {
    requireOnline("assign user as owner");

    // Get the dining spot name to use as business_name
    const { data: diningSpot } = await supabase
      .from("dining_spots")
      .select("name")
      .eq("id", diningSpotId)
      .maybeSingle();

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
      .maybeSingle();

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
          createError,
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
      userId,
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
    invalidateDiningSpotCaches(diningSpotId, { clearPersistentCache: false });
    invalidateOwnedRestaurantsCache();

    return { success: true };
  } catch (error) {
    logger.error("[Admin] Error in assignUserAsOwner:", error);
    return { success: false, error: "An unexpected error occurred" };
  }
};

export const approveRestaurantOwner = async (
  ownerId: string,
  adminUserId: string,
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
  reason: string,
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
  try {
    logger.log("[Admin] Fetching pending submissions...");

    const { data, error, count } = await supabase
      .from("restaurant_submissions")
      .select("*", { count: "exact" })
      .eq("submission_status", "pending")
      .order("created_at", { ascending: false });

    if (error) {
      logger.error("[Admin] Error fetching pending submissions:", error);
      logger.error("[Admin] Error details:", JSON.stringify(error));
      return [];
    }

    logger.log(
      "[Admin] Found",
      count,
      "pending submissions, data:",
      data?.length || 0,
    );
    return data || [];
  } catch (err) {
    logger.error("[Admin] Exception fetching pending submissions:", err);
    return [];
  }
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
  adminUserId: string,
): Promise<SubmissionApprovalResult> => {
  try {
    requireOnline("approve restaurant submission");

    const { data, error } = await supabase.rpc(
      "approve_restaurant_submission",
      {
        submission_uuid: submissionId,
        admin_uuid: adminUserId,
      },
    );

    if (error) {
      logger.error("[Admin] Error approving submission via RPC:", error);
      const reconciledResult = await getApprovedSubmissionResult(submissionId);
      if (reconciledResult) {
        return reconciledResult;
      }

      const recoveredResult = await recoverPartialApprovedSubmission(
        submissionId,
        adminUserId,
      );
      if (recoveredResult) {
        return recoveredResult;
      }

      return await approveRestaurantSubmissionFallback(
        submissionId,
        adminUserId,
        error.message,
      );
    }

    const rpcResult = parseRpcResult(data);
    if (!rpcResult) {
      logger.error("[Admin] Unexpected approval RPC result:", data);
      const reconciledResult = await getApprovedSubmissionResult(submissionId);
      if (reconciledResult) {
        return reconciledResult;
      }

      return await approveRestaurantSubmissionFallback(
        submissionId,
        adminUserId,
      );
    }

    if (!rpcResult.success) {
      logger.error(
        "[Admin] Approval RPC rejected submission:",
        rpcResult.error,
      );
      const reconciledResult = await getApprovedSubmissionResult(submissionId);
      if (reconciledResult) {
        return reconciledResult;
      }

      const recoveredResult = await recoverPartialApprovedSubmission(
        submissionId,
        adminUserId,
      );
      if (recoveredResult) {
        return recoveredResult;
      }

      return await approveRestaurantSubmissionFallback(
        submissionId,
        adminUserId,
        rpcResult.error,
      );
    }

    if (!rpcResult.dining_spot_id) {
      logger.error("[Admin] Approval RPC missing dining_spot_id:", data);
      return await approveRestaurantSubmissionFallback(
        submissionId,
        adminUserId,
      );
    }

    clearDiningSpotsCache();
    clearRecommendationsCache();
    invalidateDiningSpotCaches(rpcResult.dining_spot_id, {
      clearPersistentCache: false,
    });
    invalidateOwnedRestaurantsCache();

    return { success: true, diningSpotId: rpcResult.dining_spot_id };
  } catch (error) {
    logger.error("[Admin] Error in approveRestaurantSubmission:", error);
    const message = error instanceof Error ? error.message : undefined;
    return await approveRestaurantSubmissionFallback(
      submissionId,
      adminUserId,
      message,
    );
  }
};

const getApprovedSubmissionResult = async (
  submissionId: string,
): Promise<SubmissionApprovalResult | null> => {
  const { data: submission, error } = await supabase
    .from("restaurant_submissions")
    .select("id, submission_status, dining_spot_id")
    .eq("id", submissionId)
    .maybeSingle();

  if (error) {
    logger.warn(
      "[Admin] Could not reconcile submission approval state:",
      error,
    );
    return null;
  }

  if (
    submission?.submission_status === "approved" &&
    typeof submission.dining_spot_id === "string" &&
    submission.dining_spot_id.length > 0
  ) {
    clearDiningSpotsCache();
    clearRecommendationsCache();
    invalidateDiningSpotCaches(submission.dining_spot_id, {
      clearPersistentCache: false,
    });
    invalidateOwnedRestaurantsCache();

    return { success: true, diningSpotId: submission.dining_spot_id };
  }

  return null;
};

const recoverPartialApprovedSubmission = async (
  submissionId: string,
  adminUserId: string,
): Promise<SubmissionApprovalResult | null> => {
  const { data: submission, error: submissionError } = await supabase
    .from("restaurant_submissions")
    .select(
      "id, name, address, latitude, longitude, submission_status, dining_spot_id",
    )
    .eq("id", submissionId)
    .maybeSingle();

  if (submissionError || !submission) {
    logger.warn(
      "[Admin] Could not load submission for partial approval recovery:",
      submissionError,
    );
    return null;
  }

  if (submission.submission_status !== "pending" || submission.dining_spot_id) {
    return null;
  }

  const { data: matchingSpot, error: matchingSpotError } = await supabase
    .from("dining_spots")
    .select("id, name, address, latitude, longitude")
    .ilike("name", submission.name)
    .maybeSingle();

  if (matchingSpotError || !matchingSpot?.id) {
    logger.warn(
      "[Admin] Could not find matching dining spot for approval recovery:",
      matchingSpotError,
    );
    return null;
  }

  const normalizedSubmissionAddress = (submission.address || "")
    .trim()
    .toLowerCase();
  const normalizedSpotAddress = (matchingSpot.address || "")
    .trim()
    .toLowerCase();
  const sameAddress =
    normalizedSubmissionAddress.length > 0 &&
    normalizedSubmissionAddress === normalizedSpotAddress;
  const sameLatitude =
    Math.abs(Number(matchingSpot.latitude) - Number(submission.latitude)) <
    0.0001;
  const sameLongitude =
    Math.abs(Number(matchingSpot.longitude) - Number(submission.longitude)) <
    0.0001;

  if (!sameAddress && !(sameLatitude && sameLongitude)) {
    return null;
  }

  const now = new Date().toISOString();
  const { error: updateError } = await supabase
    .from("restaurant_submissions")
    .update({
      submission_status: "approved",
      dining_spot_id: matchingSpot.id,
      reviewed_at: now,
      reviewed_by: adminUserId,
      updated_at: now,
    })
    .eq("id", submissionId);

  if (updateError) {
    logger.warn(
      "[Admin] Could not backfill recovered submission approval:",
      updateError,
    );
    return null;
  }

  clearDiningSpotsCache();
  clearRecommendationsCache();
  invalidateDiningSpotCaches(matchingSpot.id, {
    clearPersistentCache: false,
  });
  invalidateOwnedRestaurantsCache();

  return { success: true, diningSpotId: matchingSpot.id };
};

export const findExistingDiningSpotMatch = async (
  submission: Pick<
    RestaurantSubmission,
    "name" | "address" | "latitude" | "longitude"
  >,
): Promise<ExistingDiningSpotMatch | null> => {
  const { data: matchingSpot, error } = await supabase
    .from("dining_spots")
    .select("id, name, address, latitude, longitude")
    .ilike("name", submission.name)
    .maybeSingle();

  if (error || !matchingSpot?.id) {
    if (error) {
      logger.warn("[Admin] Could not query existing dining spot match:", error);
    }
    return null;
  }

  const normalizedSubmissionAddress = (submission.address || "")
    .trim()
    .toLowerCase();
  const normalizedSpotAddress = (matchingSpot.address || "")
    .trim()
    .toLowerCase();
  const sameAddress =
    normalizedSubmissionAddress.length > 0 &&
    normalizedSubmissionAddress === normalizedSpotAddress;
  const sameLatitude =
    Math.abs(Number(matchingSpot.latitude) - Number(submission.latitude)) <
    0.0001;
  const sameLongitude =
    Math.abs(Number(matchingSpot.longitude) - Number(submission.longitude)) <
    0.0001;

  return sameAddress || (sameLatitude && sameLongitude) ? matchingSpot : null;
};

export const finalizeApprovedSubmission = async (
  submissionId: string,
  adminUserId: string,
  diningSpotId: string,
): Promise<boolean> => {
  const now = new Date().toISOString();
  const { error } = await supabase
    .from("restaurant_submissions")
    .update({
      submission_status: "approved",
      dining_spot_id: diningSpotId,
      reviewed_at: now,
      reviewed_by: adminUserId,
      updated_at: now,
    })
    .eq("id", submissionId);

  if (error) {
    logger.error("[Admin] Could not finalize approved submission:", error);
    return false;
  }

  return true;
};

const approveRestaurantSubmissionFallback = async (
  submissionId: string,
  adminUserId: string,
  rpcErrorMessage?: string,
): Promise<SubmissionApprovalResult> => {
  const shouldUseFallback =
    !rpcErrorMessage ||
    /user_notifications|restaurant_image|title|message|notification/i.test(
      rpcErrorMessage,
    );

  if (!shouldUseFallback) {
    return {
      success: false,
      error:
        rpcErrorMessage || "Approval failed during secure server approval.",
    };
  }

  logger.warn(
    "[Admin] Falling back to client approval flow for submission:",
    submissionId,
    rpcErrorMessage || "unknown rpc error",
  );

  const { data: submission, error: submissionError } = await supabase
    .from("restaurant_submissions")
    .select("*")
    .eq("id", submissionId)
    .maybeSingle();

  if (submissionError || !submission) {
    logger.error(
      "[Admin] Fallback could not load submission:",
      submissionError,
    );
    return {
      success: false,
      error:
        submissionError?.message ||
        "Could not load this submission for approval.",
    };
  }

  if (submission.submission_status !== "pending") {
    logger.warn(
      "[Admin] Fallback approval skipped non-pending submission:",
      submission.submission_status,
    );
    return submission.dining_spot_id
      ? { success: true, diningSpotId: submission.dining_spot_id }
      : {
          success: false,
          error: `Submission is already ${submission.submission_status}.`,
        };
  }

  const { data: owner, error: ownerError } = await supabase
    .from("restaurant_owners")
    .select("user_id")
    .eq("id", submission.owner_id)
    .maybeSingle();

  if (ownerError) {
    logger.error("[Admin] Fallback could not load owner user id:", ownerError);
    return {
      success: false,
      error: ownerError.message || "Could not resolve the submission owner.",
    };
  }

  const diningSpotPayload: DiningSpotInsertPayload = {
    name: submission.name,
    description: submission.description,
    address: submission.address,
    latitude: submission.latitude,
    longitude: submission.longitude,
    food_category: submission.food_category,
    image_url: submission.image_url,
    logo_image: submission.logo_image,
    phone: submission.phone,
    website: submission.website,
    foodpanda_url: submission.foodpanda_url,
    hours: submission.hours,
    owner_id: owner?.user_id ?? null,
    is_visible: false,
  };

  const { data: createdSpot, error: createError } = await supabase
    .from("dining_spots")
    .insert(diningSpotPayload)
    .select("id")
    .single();

  if (createError || !createdSpot?.id) {
    logger.error("[Admin] Fallback could not create dining spot:", createError);
    return {
      success: false,
      error:
        createError?.message ||
        "Could not create the dining spot record during approval.",
    };
  }

  const now = new Date().toISOString();
  const { error: submissionUpdateError } = await supabase
    .from("restaurant_submissions")
    .update({
      submission_status: "approved",
      dining_spot_id: createdSpot.id,
      reviewed_at: now,
      reviewed_by: adminUserId,
      updated_at: now,
    })
    .eq("id", submissionId);

  if (submissionUpdateError) {
    logger.error(
      "[Admin] Fallback could not update submission status:",
      submissionUpdateError,
    );
    return {
      success: false,
      error:
        submissionUpdateError.message ||
        "Could not mark the submission as approved.",
    };
  }

  const { error: visibilityError } = await supabase
    .from("dining_spots")
    .update({ is_visible: true, updated_at: now })
    .eq("id", createdSpot.id);

  if (visibilityError) {
    logger.error(
      "[Admin] Fallback could not restore dining spot visibility:",
      visibilityError,
    );
    return {
      success: false,
      error:
        visibilityError.message ||
        "The dining spot was created but could not be made visible.",
    };
  }

  clearDiningSpotsCache();
  clearRecommendationsCache();
  invalidateDiningSpotCaches(createdSpot.id, {
    clearPersistentCache: false,
  });
  invalidateOwnedRestaurantsCache();

  return { success: true, diningSpotId: createdSpot.id };
};

export const rejectRestaurantSubmission = async (
  submissionId: string,
  reason: string,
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
  food_category: string | null;
  image_url: string | null;
  logo_image: string | null;
  phone: string | null;
  website: string | null;
  foodpanda_url: string | null;
  hours: string | null;
  accepts_gcash?: boolean;
  is_visible?: boolean;
}): Promise<string | null> => {
  requireOnline("create dining spot");

  const payload = { is_visible: true, ...spot };

  const { data, error } = await supabase
    .from("dining_spots")
    .insert(payload)
    .select("id")
    .single();

  if (error) {
    logger.error("[Admin] Error creating dining spot:", error);
    return null;
  }

  // Clear caches to force fresh data on next load
  clearDiningSpotsCache();
  clearRecommendationsCache();
  invalidateDiningSpotCaches(data?.id || null, { clearPersistentCache: false });
  invalidateOwnedRestaurantsCache();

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
    food_category: string | null;
    image_url: string | null;
    logo_image: string | null;
    phone: string | null;
    website: string | null;
    foodpanda_url: string | null;
    hours: string | null;
    accepts_gcash: boolean;
    owner_id: string | null;
  }>,
): Promise<boolean> => {
  requireOnline("update dining spot");

  const normalizedUpdates = { ...updates };

  if (normalizedUpdates.phone !== undefined) {
    normalizedUpdates.phone = normalizedUpdates.phone
      ? normalizePhilippinePhone(normalizedUpdates.phone)
      : null;
  }

  if (normalizedUpdates.hours !== undefined) {
    normalizedUpdates.hours =
      normalizedUpdates.hours && validateBusinessHours(normalizedUpdates.hours)
        ? sanitizeInput(normalizedUpdates.hours)
        : null;
  }

  const { error } = await supabase
    .from("dining_spots")
    .update({
      ...normalizedUpdates,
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
  invalidateDiningSpotCaches(spotId, { clearPersistentCache: false });
  invalidateOwnedRestaurantsCache();

  return true;
};

export const toggleDiningSpotVisibility = async (
  spotId: string,
  isVisible: boolean,
): Promise<boolean> => {
  requireOnline("toggle dining spot visibility");

  const { data: currentSpot, error: readError } = await supabase
    .from("dining_spots")
    .select("phone, hours")
    .eq("id", spotId)
    .maybeSingle();

  if (readError) {
    logger.error(
      "[Admin] Error reading dining spot before visibility toggle:",
      readError,
    );
    return false;
  }

  const normalizedPhone = currentSpot?.phone
    ? normalizePhilippinePhone(currentSpot.phone)
    : null;
  const normalizedHours =
    currentSpot?.hours && validateBusinessHours(currentSpot.hours)
      ? sanitizeInput(currentSpot.hours)
      : null;

  const { error } = await supabase
    .from("dining_spots")
    .update({
      is_visible: isVisible,
      phone: normalizedPhone,
      hours: normalizedHours,
      updated_at: new Date().toISOString(),
    })
    .eq("id", spotId);

  if (error) {
    logger.error("[Admin] Error toggling dining spot visibility:", error);
    return false;
  }

  // Clear caches
  clearDiningSpotsCache();
  clearRecommendationsCache();
  invalidateDiningSpotCaches(spotId, { clearPersistentCache: false });
  invalidateOwnedRestaurantsCache();

  return true;
};

export const deleteDiningSpot = async (spotId: string): Promise<boolean> => {
  requireOnline("delete dining spot");

  // First, get the owner_id from the dining spot so we can clean up related records
  const { data: spot, error: fetchError } = await supabase
    .from("dining_spots")
    .select("owner_id")
    .eq("id", spotId)
    .maybeSingle();

  if (fetchError) {
    logger.error(
      "[Admin] Error fetching dining spot for deletion:",
      fetchError,
    );
    // Continue with deletion anyway
  }

  const ownerId = spot?.owner_id;

  // Delete the dining spot
  const { error } = await supabase
    .from("dining_spots")
    .delete()
    .eq("id", spotId);

  if (error) {
    logger.error("[Admin] Error deleting dining spot:", error);
    return false;
  }

  // Clean up related records so user can submit again
  if (ownerId) {
    // Delete the restaurant submission(s) linked to this owner
    const { error: submissionError } = await supabase
      .from("restaurant_submissions")
      .delete()
      .eq("owner_id", ownerId);

    if (submissionError) {
      logger.error(
        "[Admin] Error deleting restaurant submissions:",
        submissionError,
      );
      // Don't fail the whole operation
    }

    // Delete the restaurant owner record so user can register again
    const { error: ownerError } = await supabase
      .from("restaurant_owners")
      .delete()
      .eq("id", ownerId);

    if (ownerError) {
      logger.error("[Admin] Error deleting restaurant owner:", ownerError);
      // Don't fail the whole operation
    }

    logger.log(
      "[Admin] Cleaned up owner and submission records for owner:",
      ownerId,
    );
  }

  // Clear caches to force fresh data on next load
  clearDiningSpotsCache();
  clearRecommendationsCache();
  invalidateDiningSpotCaches(spotId, { clearPersistentCache: false });
  invalidateOwnedRestaurantsCache();

  return true;
};

// ============================================================================
// Audit Log
// ============================================================================

export const getAuditLogs = async (limit: number = 50) => {
  const { data, error } = await supabase
    .from("admin_audit_logs")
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
      "admins found",
    );

    // Create a map of user_id to admin info
    const adminMap = new Map<string, { role: AdminRole; created_at: string }>();
    (admins || []).forEach((admin) => {
      adminMap.set(admin.user_id, {
        role: admin.role as AdminRole,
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
  role: AdminRole = "super_admin",
): Promise<{ success: boolean; error?: string }> => {
  try {
    requireOnline("promote user to admin");

    // All admins are super_admin with full permissions
    const permissions: AdminPermissions = DEFAULT_ADMIN_PERMISSIONS;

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
    const rpcResult = parseRpcResult(data);
    if (rpcResult) {
      if (rpcResult.success) {
        logger.info(`[Admin] User ${userId} promoted to ${role}`);
        return { success: true };
      } else {
        return {
          success: false,
          error: rpcResult.error || "Failed to promote user",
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
  userId: string,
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
    const rpcResult = parseRpcResult(data);
    if (rpcResult) {
      if (rpcResult.success) {
        logger.info(`[Admin] Admin privileges removed from user ${userId}`);
        return { success: true };
      } else {
        return {
          success: false,
          error: rpcResult.error || "Failed to remove admin privileges",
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
// Note: With simplified role system, this just ensures super_admin permissions
export const updateAdminRole = async (
  userId: string,
  newRole: AdminRole = "super_admin",
): Promise<{ success: boolean; error?: string }> => {
  try {
    requireOnline("update admin role");

    // All admins are super_admin with full permissions
    const permissions: AdminPermissions = DEFAULT_ADMIN_PERMISSIONS;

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
    const rpcResult = parseRpcResult(data);
    if (rpcResult) {
      if (rpcResult.success) {
        logger.info(`[Admin] Updated user ${userId} role to ${newRole}`);
        return { success: true };
      } else {
        return {
          success: false,
          error: rpcResult.error || "Failed to update admin role",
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

// ============================================================================
// Platform-Wide Sales Analytics (Admin Only)
// ============================================================================

export type PlatformSalesOverview = {
  totalRevenue: number;
  totalTransactions: number;
  totalItemsSold: number;
  averageOrderValue: number;
  activeStores: number;
  periodStart: string;
  periodEnd: string;
};

export type TopPerformingSpot = {
  id: string;
  name: string;
  totalRevenue: number;
  totalTransactions: number;
  averageOrderValue: number;
  image_url: string | null;
};

export type PlatformGrowthData = {
  date: string;
  revenue: number;
  transactions: number;
};

/**
 * Get platform-wide sales overview for all stores
 */
export const getPlatformSalesOverview = async (
  startDate: string,
  endDate: string,
): Promise<PlatformSalesOverview | null> => {
  try {
    requireOnline("fetch platform sales overview");

    // Get aggregated sales data across all stores
    const { data, error } = await supabase
      .from("sales_transactions")
      .select("total_amount, items_count")
      .gte("created_at", startDate)
      .lte("created_at", endDate);

    if (error) {
      logger.error("[Admin] Error fetching platform sales:", error);
      return null;
    }

    if (!data || data.length === 0) {
      return {
        totalRevenue: 0,
        totalTransactions: 0,
        totalItemsSold: 0,
        averageOrderValue: 0,
        activeStores: 0,
        periodStart: startDate,
        periodEnd: endDate,
      };
    }

    const totalRevenue = data.reduce(
      (sum, t) => sum + (Number(t.total_amount) || 0),
      0,
    );
    const totalTransactions = data.length;
    const totalItemsSold = data.reduce(
      (sum, t) => sum + (t.items_count || 0),
      0,
    );
    const averageOrderValue =
      totalTransactions > 0 ? totalRevenue / totalTransactions : 0;

    // Get count of stores with sales in this period
    const { data: storesData } = await supabase
      .from("sales_transactions")
      .select("dining_spot_id")
      .gte("created_at", startDate)
      .lte("created_at", endDate);

    const activeStores = storesData
      ? new Set(storesData.map((s) => s.dining_spot_id)).size
      : 0;

    return {
      totalRevenue,
      totalTransactions,
      totalItemsSold,
      averageOrderValue,
      activeStores,
      periodStart: startDate,
      periodEnd: endDate,
    };
  } catch (error) {
    logger.error("[Admin] Error in getPlatformSalesOverview:", error);
    return null;
  }
};

/**
 * Get top performing spots by revenue
 */
export const getTopPerformingSpots = async (
  startDate: string,
  endDate: string,
  limit: number = 10,
): Promise<TopPerformingSpot[]> => {
  try {
    requireOnline("fetch top performing spots");

    // Get sales grouped by dining spot
    const { data: salesData, error: salesError } = await supabase
      .from("sales_transactions")
      .select("dining_spot_id, total_amount")
      .gte("created_at", startDate)
      .lte("created_at", endDate);

    if (salesError) {
      logger.error("[Admin] Error fetching sales for top spots:", salesError);
      return [];
    }

    if (!salesData || salesData.length === 0) {
      return [];
    }

    // Aggregate by dining spot
    const spotStats = new Map<
      string,
      { revenue: number; transactions: number }
    >();

    for (const sale of salesData) {
      const existing = spotStats.get(sale.dining_spot_id) || {
        revenue: 0,
        transactions: 0,
      };
      existing.revenue += Number(sale.total_amount) || 0;
      existing.transactions += 1;
      spotStats.set(sale.dining_spot_id, existing);
    }

    // Get spot details
    const spotIds = Array.from(spotStats.keys());
    const { data: spotsData, error: spotsError } = await supabase
      .from("dining_spots")
      .select("id, name, image_url")
      .in("id", spotIds);

    if (spotsError) {
      logger.error("[Admin] Error fetching spot details:", spotsError);
      return [];
    }

    // Combine and sort
    const results: TopPerformingSpot[] = (spotsData || [])
      .map((spot) => {
        const stats = spotStats.get(spot.id)!;
        return {
          id: spot.id,
          name: spot.name,
          totalRevenue: stats.revenue,
          totalTransactions: stats.transactions,
          averageOrderValue:
            stats.transactions > 0 ? stats.revenue / stats.transactions : 0,
          image_url: spot.image_url,
        };
      })
      .sort((a, b) => b.totalRevenue - a.totalRevenue)
      .slice(0, limit);

    return results;
  } catch (error) {
    logger.error("[Admin] Error in getTopPerformingSpots:", error);
    return [];
  }
};

/**
 * Get daily platform growth data for charts
 */
export const getPlatformGrowthData = async (
  startDate: string,
  endDate: string,
): Promise<PlatformGrowthData[]> => {
  try {
    requireOnline("fetch platform growth data");

    const { data, error } = await supabase
      .from("sales_transactions")
      .select("created_at, total_amount")
      .gte("created_at", startDate)
      .lte("created_at", endDate)
      .order("created_at", { ascending: true });

    if (error) {
      logger.error("[Admin] Error fetching growth data:", error);
      return [];
    }

    if (!data || data.length === 0) {
      return [];
    }

    // Group by date
    const dailyData = new Map<
      string,
      { revenue: number; transactions: number }
    >();

    for (const sale of data) {
      const date = new Date(sale.created_at).toISOString().split("T")[0];
      const existing = dailyData.get(date) || { revenue: 0, transactions: 0 };
      existing.revenue += Number(sale.total_amount) || 0;
      existing.transactions += 1;
      dailyData.set(date, existing);
    }

    // Convert to array
    return Array.from(dailyData.entries()).map(([date, stats]) => ({
      date,
      revenue: stats.revenue,
      transactions: stats.transactions,
    }));
  } catch (error) {
    logger.error("[Admin] Error in getPlatformGrowthData:", error);
    return [];
  }
};

export type CampusServiceSpot = {
  id: string;
  name: string;
  description: string | null;
  address: string | null;
  latitude: number;
  longitude: number;
  service_category: string; // Can be comma-separated for multiple categories
  image_url: string | null;
  phone: string | null;
  hours: string | null;
  is_visible: boolean;
  has_items: boolean; // Enable items/services list feature
  owner_id: string | null;
  accepts_gcash?: boolean;
  average_rating: number;
  total_reviews: number;
  created_at: string;
  owner_info?: {
    user_id: string;
    full_name: string | null;
    email: string | null;
    owner_name: string | null;
    business_name: string | null;
  } | null;
};

export const SERVICE_CATEGORY_LABELS: Record<CampusServiceCategory, string> = {
  printing: "Printing Services",
  photocopy: "Photocopy Center",
  souvenir: "Souvenir Shop",
  laundry: "Laundry Services",
  school_supplies: "School Supplies",
  services: "General Services",
  other: "Other",
};

/**
 * Get all campus service spots
 */
export const getCampusServices = async (): Promise<CampusServiceSpot[]> => {
  try {
    const { data, error } = await supabase
      .from("campus_services")
      .select(
        `
        id, name, description, address, latitude, longitude,
        service_category, image_url, phone, hours, is_visible,
        has_items, owner_id, accepts_gcash, average_rating, total_reviews, created_at
      `,
      )
      .order("name", { ascending: true });

    if (error) {
      logger.error("[Admin] Error fetching campus services:", error);
      return [];
    }

    const services = (data || []) as CampusServiceSpot[];
    const ownerUserIds = [
      ...new Set(services.map((service) => service.owner_id).filter(Boolean)),
    ] as string[];

    if (ownerUserIds.length === 0) {
      return services;
    }

    const { data: profiles, error: profilesError } = await supabase
      .from("users_profiles")
      .select("id, full_name, email")
      .in("id", ownerUserIds);

    if (profilesError) {
      logger.warn(
        "[Admin] Error fetching owner profiles (continuing without profiles):",
        profilesError,
      );
    }

    const { data: owners, error: ownersError } = await supabase
      .from("restaurant_owners")
      .select("user_id, owner_name, business_name")
      .in("user_id", ownerUserIds);

    if (ownersError) {
      logger.warn(
        "[Admin] Error fetching restaurant owners (continuing without owner records):",
        ownersError,
      );
    }

    const profilesMap = new Map<
      string,
      { full_name: string | null; email: string | null }
    >();
    (profiles || []).forEach((profile) => {
      profilesMap.set(profile.id, {
        full_name: profile.full_name,
        email: profile.email,
      });
    });

    const ownersMap = new Map<
      string,
      { owner_name: string | null; business_name: string | null }
    >();
    (owners || []).forEach((owner) => {
      ownersMap.set(owner.user_id, {
        owner_name: owner.owner_name,
        business_name: owner.business_name,
      });
    });

    return services.map((service) => {
      if (!service.owner_id) {
        return { ...service, owner_info: null };
      }

      const profile = profilesMap.get(service.owner_id);
      const ownerRecord = ownersMap.get(service.owner_id);

      return {
        ...service,
        owner_info: {
          user_id: service.owner_id,
          full_name: profile?.full_name || null,
          email: profile?.email || null,
          owner_name: ownerRecord?.owner_name || null,
          business_name: ownerRecord?.business_name || null,
        },
      };
    });
  } catch (error) {
    logger.error("[Admin] Error in getCampusServices:", error);
    return [];
  }
};

/**
 * Create a new campus service spot
 */
export const createCampusService = async (
  service: Omit<
    CampusServiceSpot,
    "id" | "average_rating" | "total_reviews" | "created_at"
  >,
): Promise<{ success: boolean; id?: string; error?: string }> => {
  try {
    requireOnline("create campus service");

    const { data, error } = await supabase
      .from("campus_services")
      .insert({
        name: service.name,
        description: service.description,
        address: service.address,
        latitude: service.latitude,
        longitude: service.longitude,
        service_category: service.service_category,
        image_url: service.image_url,
        phone: service.phone,
        hours: service.hours,
        is_visible: service.is_visible,
        has_items: service.has_items,
        owner_id: service.owner_id,
        accepts_gcash: service.accepts_gcash ?? false,
        // Default values for required fields
        average_rating: 0,
        total_reviews: 0,
      })
      .select("id")
      .single();

    if (error) {
      logger.error("[Admin] Error creating campus service:", error);
      return { success: false, error: error.message };
    }

    logger.info("[Admin] Campus service created:", {
      id: data.id,
      name: service.name,
      category: service.service_category,
    });

    clearCampusServicesCache();
    invalidateCampusServiceCaches(data.id, { clearPersistentCache: false });

    return { success: true, id: data.id };
  } catch (error) {
    logger.error("[Admin] Error in createCampusService:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
};

/**
 * Update a campus service spot
 */
export const updateCampusService = async (
  id: string,
  updates: Partial<
    Omit<
      CampusServiceSpot,
      "id" | "average_rating" | "total_reviews" | "created_at"
    >
  >,
): Promise<{ success: boolean; error?: string }> => {
  try {
    requireOnline("update campus service");

    // Prepare database updates
    const dbUpdates: Record<string, unknown> = { ...updates };

    const { error } = await supabase
      .from("campus_services")
      .update({
        ...dbUpdates,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);

    if (error) {
      logger.error("[Admin] Error updating campus service:", error);
      return { success: false, error: error.message };
    }

    logger.info("[Admin] Campus service updated:", { id, updates });

    clearCampusServicesCache();
    invalidateCampusServiceCaches(id, { clearPersistentCache: false });

    return { success: true };
  } catch (error) {
    logger.error("[Admin] Error in updateCampusService:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
};

/**
 * Delete a campus service spot
 */
export const deleteCampusService = async (
  id: string,
): Promise<{ success: boolean; error?: string }> => {
  try {
    requireOnline("delete campus service");

    // Get the service name for logging
    const { data: service } = await supabase
      .from("campus_services")
      .select("name")
      .eq("id", id)
      .maybeSingle();

    const { error } = await supabase
      .from("campus_services")
      .delete()
      .eq("id", id);

    if (error) {
      logger.error("[Admin] Error deleting campus service:", error);
      return { success: false, error: error.message };
    }

    logger.info("[Admin] Campus service deleted:", {
      id,
      name: service?.name,
    });

    clearCampusServicesCache();
    invalidateCampusServiceCaches(id, { clearPersistentCache: false });

    return { success: true };
  } catch (error) {
    logger.error("[Admin] Error in deleteCampusService:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
};

// ============================================================================
// Service Items Management (for campus services)
// ============================================================================

export type ServiceItem = {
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

async function readServiceItemsCache(
  campusServiceId: string,
): Promise<ServiceItem[]> {
  try {
    const raw = await AsyncStorage.getItem(
      buildServiceItemsCacheKey(campusServiceId),
    );
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ServiceItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    logger.error("[Admin] Failed reading service items cache:", error);
    return [];
  }
}

async function writeServiceItemsCache(
  campusServiceId: string,
  items: ServiceItem[],
): Promise<void> {
  try {
    await AsyncStorage.setItem(
      buildServiceItemsCacheKey(campusServiceId),
      JSON.stringify(items),
    );
  } catch (error) {
    logger.error("[Admin] Failed writing service items cache:", error);
  }
}

async function patchServiceItemAcrossCaches(
  itemId: string,
  patcher: (item: ServiceItem) => ServiceItem | null,
): Promise<void> {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const cacheKeys = keys.filter((key) =>
      key.startsWith(SERVICE_ITEMS_CACHE_PREFIX),
    );
    if (cacheKeys.length === 0) return;

    const entries = await AsyncStorage.multiGet(cacheKeys);
    const writes: [string, string][] = [];

    for (const [key, raw] of entries) {
      if (!raw) continue;
      let parsed: ServiceItem[];
      try {
        parsed = JSON.parse(raw) as ServiceItem[];
      } catch {
        continue;
      }
      if (!Array.isArray(parsed)) continue;

      let changed = false;
      const nextItems: ServiceItem[] = [];
      for (const item of parsed) {
        if (item.id !== itemId) {
          nextItems.push(item);
          continue;
        }
        const next = patcher(item);
        changed = true;
        if (next) {
          nextItems.push(next);
        }
      }

      if (changed) {
        writes.push([key, JSON.stringify(nextItems)]);
      }
    }

    if (writes.length > 0) {
      await AsyncStorage.multiSet(writes);
    }
  } catch (error) {
    logger.error("[Admin] Failed patching cached service items:", error);
  }
}

/**
 * Get all service items for a campus service spot
 */
export const getServiceItems = async (
  campusServiceId: string,
): Promise<ServiceItem[]> => {
  if (!isOnline()) {
    return readServiceItemsCache(campusServiceId);
  }

  try {
    const { data, error } = await supabase
      .from("service_items")
      .select("*")
      .eq("campus_service_id", campusServiceId)
      .order("category", { ascending: true, nullsFirst: false })
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true });

    if (error) {
      logger.error("[Admin] Error fetching service items:", error);
      return readServiceItemsCache(campusServiceId);
    }

    const items = (data || []) as ServiceItem[];
    await writeServiceItemsCache(campusServiceId, items);
    return items;
  } catch (error) {
    logger.error("[Admin] Error in getServiceItems:", error);
    return readServiceItemsCache(campusServiceId);
  }
};

/**
 * Create a new service item
 */
export const createServiceItem = async (
  item: Omit<ServiceItem, "id" | "created_at" | "updated_at">,
  options: { fromSync?: boolean } = {},
): Promise<{
  success: boolean;
  id?: string;
  queued?: boolean;
  message?: string;
  error?: string;
}> => {
  if (!options.fromSync && !isOnline()) {
    const tempId = `temp_service_item_${Date.now().toString(36)}`;
    const nowIso = new Date().toISOString();
    const optimisticItem: ServiceItem = {
      id: tempId,
      ...item,
      created_at: nowIso,
      updated_at: nowIso,
    };
    const cached = await readServiceItemsCache(item.campus_service_id);
    await writeServiceItemsCache(item.campus_service_id, [
      ...cached,
      optimisticItem,
    ]);

    await syncQueue.enqueue("CREATE_SERVICE_ITEM", item, {
      priority: 2,
      maxRetries: 6,
      dedupeKey: `service-item:create:${item.campus_service_id}:${item.name.trim().toLowerCase()}`,
      conflictPolicy: "client-wins",
    });
    return {
      success: true,
      id: tempId,
      queued: true,
      message: "Saved offline. Syncing when connection is restored.",
    };
  }

  try {
    const { data, error } = await supabase
      .from("service_items")
      .insert(item)
      .select("id")
      .single();

    if (error) {
      if (
        !options.fromSync &&
        isLikelyNetworkErrorMessage(error.message || "")
      ) {
        await syncQueue.enqueue("CREATE_SERVICE_ITEM", item, {
          priority: 2,
          maxRetries: 6,
          dedupeKey: `service-item:create:${item.campus_service_id}:${item.name.trim().toLowerCase()}`,
          conflictPolicy: "client-wins",
        });
        return {
          success: true,
          queued: true,
          message: "Saved offline. Syncing when connection is restored.",
        };
      }
      logger.error("[Admin] Error creating service item:", error);
      return { success: false, error: error.message };
    }

    logger.info("[Admin] Service item created:", {
      id: data.id,
      name: item.name,
    });
    clearCampusServicesCache();
    invalidateCampusServiceCaches(item.campus_service_id, {
      clearPersistentCache: false,
    });
    return { success: true, id: data.id };
  } catch (error) {
    logger.error("[Admin] Error in createServiceItem:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
};

/**
 * Update a service item
 */
export const updateServiceItem = async (
  id: string,
  updates: Partial<
    Omit<ServiceItem, "id" | "campus_service_id" | "created_at" | "updated_at">
  >,
  options: { fromSync?: boolean } = {},
): Promise<{
  success: boolean;
  queued?: boolean;
  message?: string;
  error?: string;
}> => {
  if (!options.fromSync && !isOnline()) {
    await patchServiceItemAcrossCaches(id, (item) => ({
      ...item,
      ...updates,
      updated_at: new Date().toISOString(),
    }));

    await syncQueue.enqueue(
      "UPDATE_SERVICE_ITEM",
      { id, updates },
      {
        priority: 2,
        maxRetries: 6,
        dedupeKey: `service-item:update:${id}`,
        conflictPolicy: "latest-wins",
      },
    );
    return {
      success: true,
      queued: true,
      message: "Saved offline. Syncing when connection is restored.",
    };
  }

  try {
    const { error } = await supabase
      .from("service_items")
      .update(updates)
      .eq("id", id);

    if (error) {
      if (
        !options.fromSync &&
        isLikelyNetworkErrorMessage(error.message || "")
      ) {
        await patchServiceItemAcrossCaches(id, (item) => ({
          ...item,
          ...updates,
          updated_at: new Date().toISOString(),
        }));
        await syncQueue.enqueue(
          "UPDATE_SERVICE_ITEM",
          { id, updates },
          {
            priority: 2,
            maxRetries: 6,
            dedupeKey: `service-item:update:${id}`,
            conflictPolicy: "latest-wins",
          },
        );
        return {
          success: true,
          queued: true,
          message: "Saved offline. Syncing when connection is restored.",
        };
      }
      logger.error("[Admin] Error updating service item:", error);
      return { success: false, error: error.message };
    }

    logger.info("[Admin] Service item updated:", { id });
    clearCampusServicesCache();
    invalidateCampusServiceCaches(undefined, { clearPersistentCache: false });
    return { success: true };
  } catch (error) {
    logger.error("[Admin] Error in updateServiceItem:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
};

/**
 * Delete a service item
 */
export const deleteServiceItem = async (
  id: string,
  options: { fromSync?: boolean } = {},
): Promise<{
  success: boolean;
  queued?: boolean;
  message?: string;
  error?: string;
}> => {
  if (!options.fromSync && !isOnline()) {
    await patchServiceItemAcrossCaches(id, () => null);
    await syncQueue.enqueue(
      "DELETE_SERVICE_ITEM",
      { id },
      {
        priority: 2,
        maxRetries: 6,
        dedupeKey: `service-item:delete:${id}`,
        conflictPolicy: "client-wins",
      },
    );
    return {
      success: true,
      queued: true,
      message: "Saved offline. Syncing when connection is restored.",
    };
  }

  try {
    const { error } = await supabase
      .from("service_items")
      .delete()
      .eq("id", id);

    if (error) {
      if (
        !options.fromSync &&
        isLikelyNetworkErrorMessage(error.message || "")
      ) {
        await patchServiceItemAcrossCaches(id, () => null);
        await syncQueue.enqueue(
          "DELETE_SERVICE_ITEM",
          { id },
          {
            priority: 2,
            maxRetries: 6,
            dedupeKey: `service-item:delete:${id}`,
            conflictPolicy: "client-wins",
          },
        );
        return {
          success: true,
          queued: true,
          message: "Saved offline. Syncing when connection is restored.",
        };
      }
      logger.error("[Admin] Error deleting service item:", error);
      return { success: false, error: error.message };
    }

    logger.info("[Admin] Service item deleted:", { id });
    clearCampusServicesCache();
    invalidateCampusServiceCaches(undefined, { clearPersistentCache: false });
    return { success: true };
  } catch (error) {
    logger.error("[Admin] Error in deleteServiceItem:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
};

/**
 * Bulk update service items order
 */
export const updateServiceItemsOrder = async (
  items: { id: string; sort_order: number }[],
): Promise<{ success: boolean; error?: string }> => {
  try {
    requireOnline("update service items order");

    // Update each item's sort_order
    for (const item of items) {
      const { error } = await supabase
        .from("service_items")
        .update({ sort_order: item.sort_order })
        .eq("id", item.id);

      if (error) {
        logger.error("[Admin] Error updating service item order:", error);
        return { success: false, error: error.message };
      }
    }

    logger.info("[Admin] Service items order updated:", {
      count: items.length,
    });
    return { success: true };
  } catch (error) {
    logger.error("[Admin] Error in updateServiceItemsOrder:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
};
