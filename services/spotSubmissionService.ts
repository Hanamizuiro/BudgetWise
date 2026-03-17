import { logger } from "@/utils/logger";
import { sanitizeInput } from "@/utils/security";
import {
  normalizeBusinessName,
  normalizePhilippinePhone,
  validateBusinessHours,
} from "@/utils/validation";
import { isOnline } from "./networkDetector";
import { clearDiningSpotsCache } from "./offlineCache";
import { invalidateDiningSpotCaches } from "./restaurantService";
import { supabase } from "./supabase";

// Network check helper - returns error result if offline
const checkOnline = (
  operation: string,
): { success: false; error: string } | null => {
  if (!isOnline()) {
    return {
      success: false,
      error: `Cannot ${operation} while offline. Please check your connection.`,
    };
  }
  return null;
};

const hasDuplicateSpotName = async (
  name: string,
  excludeSubmissionId?: string,
): Promise<boolean> => {
  const normalizedName = normalizeBusinessName(name);
  if (!normalizedName) return false;

  const [spotsResult, submissionsResult] = await Promise.all([
    supabase.from("dining_spots").select("id, name").limit(100),
    (excludeSubmissionId
      ? supabase
          .from("restaurant_submissions")
          .select("id, name, submission_status")
          .neq("id", excludeSubmissionId)
      : supabase
          .from("restaurant_submissions")
          .select("id, name, submission_status")
    ).not("submission_status", "in", "(rejected,deleted)"),
  ]);

  const spotDuplicate =
    spotsResult.data?.some(
      (spot) => normalizeBusinessName(spot.name) === normalizedName,
    ) ?? false;
  if (spotDuplicate) return true;

  return (
    submissionsResult.data?.some(
      (submission) => normalizeBusinessName(submission.name) === normalizedName,
    ) ?? false
  );
};

export type SpotSubmissionStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "changes_requested"
  | "deleted";

export type SpotSubmission = {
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
  submission_status: SpotSubmissionStatus;
  reviewed_at: string | null;
  reviewed_by: string | null;
  admin_notes: string | null;
  rejection_reason: string | null;
  dining_spot_id: string | null;
  restaurant_id?: string | null; // Alias for dining_spot_id for compatibility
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

const normalizeRestaurantOwner = (owner: {
  id: string;
  user_id: string;
  business_name: string;
  owner_name: string;
  phone: string;
  email: string;
  verification_status: "pending" | "approved" | "rejected";
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
}): RestaurantOwner => ({
  ...owner,
  business_permit_url: null,
  valid_id_url: null,
  verified_at: null,
  verified_by: null,
});

const normalizeSpotSubmission = (
  submission: SpotSubmission,
): SpotSubmission => ({
  ...submission,
  restaurant_id: submission.dining_spot_id,
});

/**
 * Register as a restaurant owner
 */
export const registerAsOwner = async (data: {
  business_name: string;
  owner_name: string;
  phone: string;
  email: string;
  user_id: string;
}): Promise<{ success: boolean; error?: string; ownerId?: string }> => {
  // Check network connectivity first
  const offlineError = checkOnline("register as owner");
  if (offlineError) return offlineError;

  try {
    // Sanitize input data
    const sanitizedData = {
      business_name: sanitizeInput(data.business_name, { maxLength: 100 }),
      owner_name: sanitizeInput(data.owner_name, { maxLength: 100 }),
      phone: sanitizeInput(data.phone, { maxLength: 20 }),
      email: sanitizeInput(data.email, { maxLength: 254 }),
      user_id: data.user_id,
    };

    // Check if user is already registered
    const { data: existingOwner } = await supabase
      .from("restaurant_owners")
      .select("id, verification_status")
      .eq("user_id", sanitizedData.user_id)
      .maybeSingle();

    if (existingOwner) {
      return {
        success: false,
        error: `You are already registered as a restaurant owner (Status: ${existingOwner.verification_status})`,
      };
    }

    const { data: owner, error } = await supabase
      .from("restaurant_owners")
      .insert({
        user_id: data.user_id,
        business_name: data.business_name,
        owner_name: data.owner_name,
        phone: data.phone,
        email: data.email,
        verification_status: "approved",
        verified_at: new Date().toISOString(),
      })
      .select("id")
      .single();

    if (error) {
      logger.error("[SpotSubmission] Error registering owner:", error);
      return {
        success: false,
        error: error.message || "Failed to register as restaurant owner",
      };
    }

    return {
      success: true,
      ownerId: owner.id,
    };
  } catch (error) {
    logger.error("[SpotSubmission] Error in registerAsOwner:", error);
    return {
      success: false,
      error: "An unexpected error occurred",
    };
  }
};

/**
 * Check if user is a registered owner
 */
export const getOwnerStatus = async (
  userId: string,
): Promise<RestaurantOwner | null> => {
  try {
    const { data, error } = await supabase
      .from("restaurant_owners")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();

    if (error) {
      logger.error("[SpotSubmission] Error fetching owner status:", error);
      return null;
    }

    return data ? normalizeRestaurantOwner(data) : null;
  } catch (error) {
    logger.error("[SpotSubmission] Error in getOwnerStatus:", error);
    return null;
  }
};

/**
 * Submit a new dining spot for admin approval
 * Each user can only submit ONE dining spot
 */
export const submitDiningSpot = async (data: {
  owner_id: string;
  name: string;
  description: string | null;
  address: string;
  latitude: number;
  longitude: number;
  food_category: string | null;
  phone: string | null;
  website: string | null;
  foodpanda_url: string | null;
  hours: string | null;
  image_url: string | null;
  logo_image: string | null;
  price_range?: number;
}): Promise<{ success: boolean; error?: string; submissionId?: string }> => {
  // Check network connectivity first
  const offlineError = checkOnline("submit dining spot");
  if (offlineError) return offlineError;

  try {
    const normalizedName = sanitizeInput(data.name || "");
    if (normalizedName.length < 3) {
      return {
        success: false,
        error: "Spot name must be at least 3 characters.",
      };
    }

    if (data.phone && !normalizePhilippinePhone(data.phone)) {
      return {
        success: false,
        error: "Please enter a valid Philippine phone number.",
      };
    }

    if (data.hours && !validateBusinessHours(data.hours)) {
      return {
        success: false,
        error:
          "Please enter valid hours (e.g., Mon-Sat 7:00 AM-8:00 PM, Sun Closed).",
      };
    }

    const hasDuplicateName = await hasDuplicateSpotName(normalizedName);
    if (hasDuplicateName) {
      return {
        success: false,
        error:
          "A stall with a very similar name already exists. Please use a unique name.",
      };
    }

    // Check if user already has an active submission (limit to 1 per user)
    // Exclude rejected and deleted submissions so users can resubmit
    const { data: existingSubmissions, error: checkError } = await supabase
      .from("restaurant_submissions")
      .select("id, name, submission_status, dining_spot_id")
      .eq("owner_id", data.owner_id)
      .not("submission_status", "in", "(rejected,deleted)");

    if (checkError) {
      logger.error(
        "[SpotSubmission] Error checking existing submissions:",
        checkError,
      );
    }

    // Filter out orphaned approved submissions (dining spot was deleted)
    let hasBlockingSubmission = false;
    let blockingSubmissionName = "";

    if (existingSubmissions && existingSubmissions.length > 0) {
      for (const sub of existingSubmissions) {
        // Pending submissions always block new submissions
        if (sub.submission_status === "pending") {
          hasBlockingSubmission = true;
          blockingSubmissionName = sub.name;
          break;
        }

        // Approved submissions only block if the dining spot still exists
        if (sub.submission_status === "approved") {
          const spotId = sub.dining_spot_id;
          if (spotId) {
            const { data: spotExists } = await supabase
              .from("dining_spots")
              .select("id")
              .eq("id", spotId)
              .maybeSingle();

            if (spotExists) {
              hasBlockingSubmission = true;
              blockingSubmissionName = sub.name;
              break;
            }
          }
          // If no spotId or spot doesn't exist, this is orphaned - don't block
        }
      }
    }

    if (hasBlockingSubmission) {
      return {
        success: false,
        error: `You have already submitted a dining spot ("${blockingSubmissionName}"). Each user can only submit one dining spot.`,
      };
    }

    const { data: submission, error } = await supabase
      .from("restaurant_submissions")
      .insert({
        ...data,
        name: normalizedName,
        phone: data.phone ? normalizePhilippinePhone(data.phone) : null,
        hours: data.hours ? sanitizeInput(data.hours) : null,
        price_range: data.price_range ?? 1,
        submission_status: "pending",
      })
      .select("id")
      .single();

    if (error) {
      logger.error("[SpotSubmission] Error submitting spot:", error);
      return {
        success: false,
        error: error.message || "Failed to submit dining spot",
      };
    }

    return {
      success: true,
      submissionId: submission.id,
    };
  } catch (error) {
    logger.error("[SpotSubmission] Error in submitDiningSpot:", error);
    return {
      success: false,
      error: "An unexpected error occurred",
    };
  }
};

/**
 * Get user's submissions
 * Excludes deleted submissions and orphaned approved submissions (dining spot was deleted)
 */
export const getUserSubmissions = async (
  ownerId: string,
): Promise<SpotSubmission[]> => {
  try {
    const { data, error } = await supabase
      .from("restaurant_submissions")
      .select("*")
      .eq("owner_id", ownerId)
      .order("created_at", { ascending: false });

    if (error) {
      logger.error("[SpotSubmission] Error fetching submissions:", error);
      return [];
    }

    if (!data || data.length === 0) {
      return [];
    }

    // Filter out orphaned approved submissions (dining spot was deleted)
    const validSubmissions: SpotSubmission[] = [];

    for (const submission of data) {
      // If submission is approved, check if the associated dining spot still exists
      if (submission.submission_status === "approved") {
        const spotId = submission.dining_spot_id;

        // If no dining_spot_id at all, this is an orphaned approved submission
        if (!spotId) {
          logger.log(
            "[SpotSubmission] Skipping approved submission without dining_spot_id:",
            submission.id,
          );
          continue;
        }

        // Verify the spot still exists
        const { data: spotExists, error: spotError } = await supabase
          .from("dining_spots")
          .select("id")
          .eq("id", spotId)
          .maybeSingle();

        // If dining spot doesn't exist anymore, skip this submission
        if (spotError || !spotExists) {
          logger.log(
            "[SpotSubmission] Skipping orphaned submission (spot deleted):",
            submission.id,
            "spotId:",
            spotId,
          );
          continue;
        }
      }

      validSubmissions.push(
        normalizeSpotSubmission(submission as SpotSubmission),
      );
    }

    // If the user already has an active submission lifecycle, hide historical
    // rejected entries so submit-spot shows the current state only.
    const hasActiveSubmission = validSubmissions.some(
      (s) =>
        s.submission_status === "approved" ||
        s.submission_status === "pending" ||
        s.submission_status === "changes_requested",
    );

    const filteredSubmissions = hasActiveSubmission
      ? validSubmissions.filter((s) => s.submission_status !== "rejected")
      : validSubmissions;

    logger.log(
      "[SpotSubmission] getUserSubmissions: total=",
      data.length,
      "valid=",
      validSubmissions.length,
      "filtered=",
      filteredSubmissions.length,
    );

    return filteredSubmissions;
  } catch (error) {
    logger.error("[SpotSubmission] Error in getUserSubmissions:", error);
    return [];
  }
};

/**
 * Get submission by ID
 */
export const getSubmissionById = async (
  submissionId: string,
): Promise<SpotSubmission | null> => {
  try {
    const { data, error } = await supabase
      .from("restaurant_submissions")
      .select("*")
      .eq("id", submissionId)
      .maybeSingle();

    if (error) {
      logger.error("[SpotSubmission] Error fetching submission:", error);
      return null;
    }

    return data ? normalizeSpotSubmission(data as SpotSubmission) : null;
  } catch (error) {
    logger.error("[SpotSubmission] Error in getSubmissionById:", error);
    return null;
  }
};

/**
 * Update a submission (for resubmitting after changes requested)
 */
export const updateSubmission = async (
  submissionId: string,
  updates: Partial<{
    name: string;
    description: string | null;
    address: string;
    latitude: number;
    longitude: number;
    food_category: string | null;
    phone: string | null;
    website: string | null;
    foodpanda_url: string | null;
    hours: string | null;
    image_url: string | null;
    logo_image: string | null;
  }>,
): Promise<{ success: boolean; error?: string }> => {
  // Check network connectivity first
  const offlineError = checkOnline("update submission");
  if (offlineError) return offlineError;

  try {
    if (typeof updates.name === "string") {
      const normalizedName = sanitizeInput(updates.name);
      if (normalizedName.length < 3) {
        return {
          success: false,
          error: "Spot name must be at least 3 characters.",
        };
      }

      const hasDuplicateName = await hasDuplicateSpotName(
        normalizedName,
        submissionId,
      );
      if (hasDuplicateName) {
        return {
          success: false,
          error:
            "A stall with a very similar name already exists. Please use a unique name.",
        };
      }

      updates.name = normalizedName;
    }

    if (updates.phone !== undefined) {
      if (!updates.phone) {
        updates.phone = null;
      } else {
        const normalizedPhone = normalizePhilippinePhone(updates.phone);
        if (!normalizedPhone) {
          return {
            success: false,
            error: "Please enter a valid Philippine phone number.",
          };
        }
        updates.phone = normalizedPhone;
      }
    }

    if (updates.hours !== undefined) {
      if (!updates.hours) {
        updates.hours = null;
      } else if (!validateBusinessHours(updates.hours)) {
        return {
          success: false,
          error:
            "Please enter valid hours (e.g., Mon-Sat 7:00 AM-8:00 PM, Sun Closed).",
        };
      } else {
        updates.hours = sanitizeInput(updates.hours);
      }
    }

    const { error } = await supabase
      .from("restaurant_submissions")
      .update({
        ...updates,
        submission_status: "pending", // Reset to pending after update
        updated_at: new Date().toISOString(),
      })
      .eq("id", submissionId);

    if (error) {
      logger.error("[SpotSubmission] Error updating submission:", error);
      return {
        success: false,
        error: error.message || "Failed to update submission",
      };
    }

    return { success: true };
  } catch (error) {
    logger.error("[SpotSubmission] Error in updateSubmission:", error);
    return {
      success: false,
      error: "An unexpected error occurred",
    };
  }
};

/**
 * Delete a submission (only if pending)
 */
export const deleteSubmission = async (
  submissionId: string,
): Promise<{ success: boolean; error?: string }> => {
  // Check network connectivity first
  const offlineError = checkOnline("delete submission");
  if (offlineError) return offlineError;

  try {
    const { error } = await supabase
      .from("restaurant_submissions")
      .delete()
      .eq("id", submissionId)
      .eq("submission_status", "pending"); // Only allow deleting pending submissions

    if (error) {
      logger.error("[SpotSubmission] Error deleting submission:", error);
      return {
        success: false,
        error: error.message || "Failed to delete submission",
      };
    }

    return { success: true };
  } catch (error) {
    logger.error("[SpotSubmission] Error in deleteSubmission:", error);
    return {
      success: false,
      error: "An unexpected error occurred",
    };
  }
};

/**
 * Toggle visibility of a dining spot (hide/show from public)
 */
export const toggleDiningSpotVisibility = async (
  diningSpotId: string,
  isVisible: boolean,
): Promise<{ success: boolean; error?: string }> => {
  // Validate diningSpotId
  if (!diningSpotId) {
    return {
      success: false,
      error: "Invalid dining spot ID",
    };
  }

  // Check network connectivity first
  const offlineError = checkOnline("update visibility");
  if (offlineError) return offlineError;

  try {
    const { data: currentSpot, error: readError } = await supabase
      .from("dining_spots")
      .select("phone, hours")
      .eq("id", diningSpotId)
      .maybeSingle();

    if (readError) {
      logger.error(
        "[SpotSubmission] Error reading dining spot before visibility update:",
        readError,
      );
      return {
        success: false,
        error: readError.message || "Failed to load restaurant details",
      };
    }

    const normalizedPhone = currentSpot?.phone
      ? normalizePhilippinePhone(currentSpot.phone)
      : null;
    const normalizedHours =
      currentSpot?.hours && validateBusinessHours(currentSpot.hours)
        ? sanitizeInput(currentSpot.hours)
        : null;

    const { data, error } = await supabase
      .from("dining_spots")
      .update({
        is_visible: isVisible,
        phone: normalizedPhone,
        hours: normalizedHours,
        updated_at: new Date().toISOString(),
      })
      .eq("id", diningSpotId)
      .select("is_visible")
      .maybeSingle();

    if (error) {
      logger.error("[SpotSubmission] Error toggling visibility:", error);
      return {
        success: false,
        error:
          error.message ||
          "Failed to update visibility. Please check contact fields in Edit Info.",
      };
    }

    // Verify the update actually took effect
    if (data?.is_visible !== isVisible) {
      logger.error(
        "[SpotSubmission] Visibility update didn't take effect - possible RLS issue",
      );
      return {
        success: false,
        error:
          "Failed to update visibility. You may not have permission to modify this restaurant.",
      };
    }

    // Clear the dining spots cache so the map refreshes with updated visibility
    await clearDiningSpotsCache();

    logger.log(
      `[SpotSubmission] Visibility updated to ${isVisible} for ${diningSpotId}`,
    );
    return { success: true };
  } catch (error) {
    logger.error(
      "[SpotSubmission] Error in toggleDiningSpotVisibility:",
      error,
    );
    return {
      success: false,
      error: "An unexpected error occurred",
    };
  }
};

/**
 * Get visibility status of a dining spot
 */
export const getDiningSpotVisibility = async (
  diningSpotId: string,
): Promise<{ isVisible: boolean | null; error?: string }> => {
  try {
    const { data, error } = await supabase
      .from("dining_spots")
      .select("is_visible")
      .eq("id", diningSpotId)
      .maybeSingle();

    if (error) {
      logger.error("[SpotSubmission] Error getting visibility:", error);
      return { isVisible: null, error: error.message };
    }

    return { isVisible: data?.is_visible ?? true };
  } catch (error) {
    logger.error("[SpotSubmission] Error in getDiningSpotVisibility:", error);
    return { isVisible: null, error: "An unexpected error occurred" };
  }
};

/**
 * Toggle pickup orders feature for a dining spot
 */
export const togglePickupOrdersEnabled = async (
  diningSpotId: string,
  isEnabled: boolean,
): Promise<{ success: boolean; error?: string }> => {
  // Validate diningSpotId
  if (!diningSpotId) {
    return {
      success: false,
      error: "Invalid dining spot ID",
    };
  }

  // Check network connectivity first
  const offlineError = checkOnline("update pickup orders setting");
  if (offlineError) return offlineError;

  try {
    const { data, error } = await supabase
      .from("dining_spots")
      .update({
        pickup_orders_enabled: isEnabled,
        updated_at: new Date().toISOString(),
      })
      .eq("id", diningSpotId)
      .select("pickup_orders_enabled")
      .maybeSingle();

    if (error) {
      logger.error("[SpotSubmission] Error toggling pickup orders:", error);
      return {
        success: false,
        error: error.message || "Failed to update pickup order setting.",
      };
    }

    // Verify the update actually took effect
    if (data?.pickup_orders_enabled !== isEnabled) {
      logger.error(
        "[SpotSubmission] Pickup orders update didn't take effect - possible RLS issue",
      );
      return {
        success: false,
        error:
          "Failed to update pickup setting. You may not have permission to modify this restaurant.",
      };
    }

    // Clear both memory and persistent caches so all screens refresh immediately
    invalidateDiningSpotCaches(diningSpotId, { clearPersistentCache: true });

    logger.log(
      `[SpotSubmission] Pickup orders enabled updated to ${isEnabled} for ${diningSpotId}`,
    );
    return { success: true };
  } catch (error) {
    logger.error(
      "[SpotSubmission] Error in togglePickupOrdersEnabled:",
      error,
    );
    return {
      success: false,
      error: "An unexpected error occurred",
    };
  }
};

/**
 * Get pickup orders enabled status of a dining spot
 */
export const getPickupOrdersEnabled = async (
  diningSpotId: string,
): Promise<{ isEnabled: boolean | null; error?: string }> => {
  try {
    const { data, error } = await supabase
      .from("dining_spots")
      .select("pickup_orders_enabled")
      .eq("id", diningSpotId)
      .maybeSingle();

    if (error) {
      logger.error("[SpotSubmission] Error getting pickup orders status:", error);
      return { isEnabled: null, error: error.message };
    }

    return { isEnabled: data?.pickup_orders_enabled ?? true };
  } catch (error) {
    logger.error("[SpotSubmission] Error in getPickupOrdersEnabled:", error);
    return { isEnabled: null, error: "An unexpected error occurred" };
  }
};
