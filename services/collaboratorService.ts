/**
 * Collaborator Service
 * Simple invite system for store owners to add helpers
 * No role hierarchy - all collaborators have equal access
 */

import { logger } from "@/utils/logger";
import { supabase } from "./supabase";

// ============================================================================
// Types
// ============================================================================

export interface Collaborator {
  id: string;
  dining_spot_id: string;
  user_id: string;
  invited_by: string;
  invite_code: string | null;
  status: "pending" | "accepted" | "revoked";
  created_at: string;
  accepted_at: string | null;
  // Joined fields
  user_email?: string | null;
  user_name?: string | null;
  restaurant_name?: string;
}

export interface InviteResult {
  success: boolean;
  invite_code?: string;
  error?: string;
}

const INVITE_CODE_LENGTH = 8;
const MAX_CODE_GENERATION_ATTEMPTS = 10;

// ============================================================================
// Invite Management
// ============================================================================

/**
 * Generate an invite code for a dining spot
 * Returns a shareable code that others can use to join
 */
export const generateInviteCode = async (
  diningSpotId: string,
): Promise<InviteResult> => {
  try {
    const { data: user } = await supabase.auth.getUser();
    if (!user.user) {
      return { success: false, error: "Not authenticated" };
    }

    // Verify user is the owner
    const { data: spot, error: spotError } = await supabase
      .from("dining_spots")
      .select("id, owner_id, name")
      .eq("id", diningSpotId)
      .maybeSingle();

    if (spotError || !spot) {
      return { success: false, error: "Restaurant not found" };
    }

    if (spot.owner_id !== user.user.id) {
      return {
        success: false,
        error: "Only the owner can generate invite codes",
      };
    }

    // Generate a unique 8-character code that is not currently active for other pending invites.
    const code = await generateUniqueInviteCode();
    if (!code) {
      return {
        success: false,
        error: "Couldn't generate a unique invite code. Please try again.",
      };
    }

    // Update all pending placeholder invites for this store, if any.
    // This prevents stale duplicate pending rows from causing inconsistent behavior.
    const { data: updatedPendingInvites, error: updateError } = await supabase
      .from("restaurant_collaborators")
      .update({ invite_code: code, invited_by: user.user.id })
      .eq("dining_spot_id", diningSpotId)
      .eq("status", "pending")
      .is("user_id", null)
      .select("id");

    if (updateError) {
      logger.error(
        "[Collaborator] Failed to update pending invites:",
        updateError,
      );
      return { success: false, error: "Failed to generate invite" };
    }

    if (updatedPendingInvites && updatedPendingInvites.length > 0) {
      logger.info("[Collaborator] Invite code regenerated:", code);
      return { success: true, invite_code: code };
    }

    // Create new pending collaborator entry with invite code
    // user_id is null until someone accepts the invite
    const { error: insertError } = await supabase
      .from("restaurant_collaborators")
      .insert({
        dining_spot_id: diningSpotId,
        user_id: null, // Will be set when invite is accepted
        invited_by: user.user.id,
        invite_code: code,
        status: "pending",
      });

    if (insertError) {
      logger.error("[Collaborator] Failed to create invite:", insertError);
      return { success: false, error: "Failed to create invite" };
    }

    logger.info("[Collaborator] Invite code generated:", code);
    return { success: true, invite_code: code };
  } catch (error) {
    logger.error("[Collaborator] Error generating invite:", error);
    return { success: false, error: "An unexpected error occurred" };
  }
};

/**
 * Accept an invite using a share code
 */
export const acceptInvite = async (
  inviteCode: string,
): Promise<{ success: boolean; restaurant_name?: string; error?: string }> => {
  try {
    const { data: user } = await supabase.auth.getUser();
    if (!user.user) {
      return { success: false, error: "Not authenticated" };
    }

    // Call the secure RPC function to join the team
    // This bypasses RLS issues by running as SECURITY DEFINER
    const normalizedCode = normalizeInviteCode(inviteCode);

    if (normalizedCode.length !== INVITE_CODE_LENGTH) {
      return {
        success: false,
        error: "Invite code must be exactly 8 characters",
      };
    }

    const { data, error } = await supabase.rpc("join_restaurant_team", {
      p_invite_code: normalizedCode,
    });

    if (error) {
      logger.error("[Collaborator] RPC Error accepting invite:", error);
      // Common deployment issue: function exists in local SQL but not in remote DB yet
      if (
        error.code === "PGRST202" ||
        error.message?.includes("Could not find the function")
      ) {
        return {
          success: false,
          error:
            "Join feature isn't fully deployed yet. Ask the admin to run the latest collaboration migration.",
        };
      }
      return { success: false, error: error.message };
    }

    // Parse the JSON result from the RPC
    // The RPC returns { success: boolean, restaurant_name?: string, error?: string }
    // but as a JSONB object, so we cast it
    const result = data as {
      success: boolean;
      restaurant_name?: string;
      error?: string;
    } | null;

    if (!result || typeof result.success !== "boolean") {
      logger.error("[Collaborator] Invalid RPC payload:", data);
      return {
        success: false,
        error: "Unable to validate invite response. Please try again.",
      };
    }

    if (!result.success) {
      return { success: false, error: result.error || "Failed to join team" };
    }

    logger.info(
      "[Collaborator] Invite accepted for:",
      result.restaurant_name || "Unknown",
    );
    return { success: true, restaurant_name: result.restaurant_name };
  } catch (error) {
    logger.error("[Collaborator] Error accepting invite:", error);
    return { success: false, error: "An unexpected error occurred" };
  }
};

// ============================================================================
// Collaborator Management
// ============================================================================

/**
 * Get all collaborators for a dining spot
 */
export const getCollaborators = async (
  diningSpotId: string,
): Promise<Collaborator[]> => {
  try {
    // First get collaborator records
    const { data: collaborators, error } = await supabase
      .from("restaurant_collaborators")
      .select("*")
      .eq("dining_spot_id", diningSpotId)
      .eq("status", "accepted")
      .order("accepted_at", { ascending: false });

    if (error) {
      logger.error("[Collaborator] Failed to fetch collaborators:", error);
      return [];
    }

    if (!collaborators || collaborators.length === 0) {
      return [];
    }

    // Get user profiles for all collaborators
    const collaboratorsWithUserId = collaborators.filter(
      (c): c is typeof c & { user_id: string } => typeof c.user_id === "string",
    );
    const userIds = collaboratorsWithUserId.map((c) => c.user_id);
    const { data: profiles } = await supabase
      .from("users_profiles")
      .select("id, full_name, email")
      .in("id", userIds);

    // Map profiles to collaborators
    const profileMap = new Map(profiles?.map((p) => [p.id, p]) || []);

    return collaboratorsWithUserId.map((c) => {
      const profile = profileMap.get(c.user_id);
      return {
        ...c,
        user_name: profile?.full_name || null,
        user_email: profile?.email || null,
      };
    });
  } catch (error) {
    logger.error("[Collaborator] Error fetching collaborators:", error);
    return [];
  }
};

/**
 * Get stores I'm collaborating on (not owner)
 */
export const getMyCollaborations = async (): Promise<
  { id: string; name: string; owner_name: string }[]
> => {
  try {
    const { data: user } = await supabase.auth.getUser();
    if (!user.user) return [];

    // First get collaborations
    const { data: collaborations, error } = await supabase
      .from("restaurant_collaborators")
      .select("dining_spot_id")
      .eq("user_id", user.user.id)
      .eq("status", "accepted");

    if (error) {
      logger.error("[Collaborator] Failed to fetch collaborations:", error);
      return [];
    }

    if (!collaborations || collaborations.length === 0) {
      return [];
    }

    // Get dining spot details separately
    const spotIds = Array.from(
      new Set(collaborations.map((c) => c.dining_spot_id)),
    );
    const { data: spots, error: spotsError } = await supabase
      .from("dining_spots")
      .select("id, name, owner_id")
      .in("id", spotIds);

    if (spotsError || !spots || spots.length === 0) {
      return [];
    }

    // Get owner profiles
    const ownerIds = spots
      .map((s) => s.owner_id)
      .filter((id): id is string => Boolean(id));

    const { data: ownerProfiles } = await supabase
      .from("users_profiles")
      .select("id, full_name")
      .in("id", ownerIds);

    const ownerMap = new Map(
      ownerProfiles?.map((p) => [p.id, p.full_name]) || [],
    );

    const uniqueBySpot = new Map(
      spots.map((s) => [
        s.id,
        {
          id: s.id,
          name: s.name,
          owner_name:
            (s.owner_id ? ownerMap.get(s.owner_id) : null) || "Unknown",
        },
      ]),
    );

    return Array.from(uniqueBySpot.values());
  } catch (error) {
    logger.error("[Collaborator] Error fetching collaborations:", error);
    return [];
  }
};

/**
 * Remove a collaborator from a dining spot
 * Note: Cannot remove the store owner
 */
export const removeCollaborator = async (
  collaboratorId: string,
  diningSpotId: string,
): Promise<{ success: boolean; error?: string }> => {
  try {
    const { data: user } = await supabase.auth.getUser();
    if (!user.user) {
      return { success: false, error: "Not authenticated" };
    }

    // Get the collaborator details
    const { data: collab, error: fetchError } = await supabase
      .from("restaurant_collaborators")
      .select("user_id, invited_by, dining_spot_id")
      .eq("id", collaboratorId)
      .maybeSingle();

    if (fetchError || !collab) {
      return { success: false, error: "Collaborator not found" };
    }

    if (collab.dining_spot_id !== diningSpotId) {
      return {
        success: false,
        error: "Collaborator does not belong to this store",
      };
    }

    // Get the store owner
    const { data: spot } = await supabase
      .from("dining_spots")
      .select("owner_id")
      .eq("id", diningSpotId)
      .maybeSingle();

    // Prevent removing the owner
    if (spot && collab.user_id === spot.owner_id) {
      return { success: false, error: "Cannot remove the store owner" };
    }

    // Only the owner (invited_by) can remove collaborators
    if (collab.invited_by !== user.user.id && spot?.owner_id !== user.user.id) {
      return {
        success: false,
        error: "Only the owner can remove collaborators",
      };
    }

    const { error } = await supabase
      .from("restaurant_collaborators")
      .delete()
      .eq("id", collaboratorId);

    if (error) {
      logger.error("[Collaborator] Failed to remove collaborator:", error);
      return { success: false, error: "Failed to remove collaborator" };
    }

    logger.info("[Collaborator] Collaborator removed");
    return { success: true };
  } catch (error) {
    logger.error("[Collaborator] Error removing collaborator:", error);
    return { success: false, error: "An unexpected error occurred" };
  }
};

/**
 * Leave a store I'm collaborating on
 */
export const leaveCollaboration = async (
  diningSpotId: string,
): Promise<{ success: boolean; error?: string }> => {
  try {
    const { data: user } = await supabase.auth.getUser();
    if (!user.user) {
      return { success: false, error: "Not authenticated" };
    }

    const { error } = await supabase
      .from("restaurant_collaborators")
      .delete()
      .eq("dining_spot_id", diningSpotId)
      .eq("user_id", user.user.id)
      .eq("status", "accepted");

    if (error) {
      logger.error("[Collaborator] Failed to leave collaboration:", error);
      return { success: false, error: "Failed to leave collaboration" };
    }

    logger.info("[Collaborator] Left collaboration");
    return { success: true };
  } catch (error) {
    logger.error("[Collaborator] Error leaving collaboration:", error);
    return { success: false, error: "An unexpected error occurred" };
  }
};

/**
 * Check if current user has access to a dining spot
 */
export const hasStoreAccess = async (
  diningSpotId: string,
): Promise<boolean> => {
  try {
    const { data: user } = await supabase.auth.getUser();
    if (!user.user) return false;

    // Check if owner
    const { data: spot } = await supabase
      .from("dining_spots")
      .select("owner_id")
      .eq("id", diningSpotId)
      .maybeSingle();

    if (spot?.owner_id === user.user.id) return true;

    // Check if collaborator
    const { data: collab } = await supabase
      .from("restaurant_collaborators")
      .select("id")
      .eq("dining_spot_id", diningSpotId)
      .eq("user_id", user.user.id)
      .eq("status", "accepted")
      .maybeSingle();

    return !!collab;
  } catch {
    return false;
  }
};

// ============================================================================
// Helpers
// ============================================================================

/**
 * Generate a random 8-character alphanumeric code
 * Excludes confusing characters (0, O, I, l, 1)
 */
const generateCode = (): string => {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < INVITE_CODE_LENGTH; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
};

const generateUniqueInviteCode = async (): Promise<string | null> => {
  for (let attempt = 0; attempt < MAX_CODE_GENERATION_ATTEMPTS; attempt += 1) {
    const candidate = generateCode();
    const { data, error } = await supabase
      .from("restaurant_collaborators")
      .select("id")
      .eq("invite_code", candidate)
      .eq("status", "pending")
      .maybeSingle();

    if (error) {
      logger.error(
        "[Collaborator] Failed checking invite-code uniqueness:",
        error,
      );
      return null;
    }

    if (!data) {
      return candidate;
    }
  }

  return null;
};

const normalizeInviteCode = (value: string): string =>
  value
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
