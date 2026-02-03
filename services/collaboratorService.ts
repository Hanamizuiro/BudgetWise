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
  user_email?: string;
  user_name?: string;
  restaurant_name?: string;
}

export interface InviteResult {
  success: boolean;
  invite_code?: string;
  error?: string;
}

// ============================================================================
// Invite Management
// ============================================================================

/**
 * Generate an invite code for a dining spot
 * Returns a shareable code that others can use to join
 */
export const generateInviteCode = async (
  diningSpotId: string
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
      .single();

    if (spotError || !spot) {
      return { success: false, error: "Restaurant not found" };
    }

    if (spot.owner_id !== user.user.id) {
      return {
        success: false,
        error: "Only the owner can generate invite codes",
      };
    }

    // Check for existing pending invite
    const { data: existingInvite } = await supabase
      .from("restaurant_collaborators")
      .select("id, invite_code")
      .eq("dining_spot_id", diningSpotId)
      .eq("status", "pending")
      .is("user_id", null)
      .single();

    // Generate a unique 8-character code
    const code = generateCode();

    if (existingInvite) {
      // Update existing pending invite with new code
      const { error: updateError } = await supabase
        .from("restaurant_collaborators")
        .update({ invite_code: code })
        .eq("id", existingInvite.id);

      if (updateError) {
        logger.error("[Collaborator] Failed to update invite:", updateError);
        return { success: false, error: "Failed to generate invite" };
      }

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
  inviteCode: string
): Promise<{ success: boolean; restaurant_name?: string; error?: string }> => {
  try {
    const { data: user } = await supabase.auth.getUser();
    if (!user.user) {
      return { success: false, error: "Not authenticated" };
    }

    // Find the pending invite
    const { data: invite, error: findError } = await supabase
      .from("restaurant_collaborators")
      .select(
        `
        id,
        dining_spot_id,
        invited_by,
        status,
        dining_spots:dining_spot_id (name, owner_id)
      `
      )
      .eq("invite_code", inviteCode.toUpperCase())
      .eq("status", "pending")
      .single();

    if (findError || !invite) {
      return { success: false, error: "Invalid or expired invite code" };
    }

    // Supabase returns joined table as object (single relation)
    const spot = invite.dining_spots as unknown as { name: string; owner_id: string };

    // Check if user is not the owner (can't collaborate on own store)
    if (spot.owner_id === user.user.id) {
      return { success: false, error: "You already own this restaurant" };
    }

    // Check if user is already a collaborator
    const { data: existing } = await supabase
      .from("restaurant_collaborators")
      .select("id")
      .eq("dining_spot_id", invite.dining_spot_id)
      .eq("user_id", user.user.id)
      .eq("status", "accepted")
      .single();

    if (existing) {
      return { success: false, error: "You're already a collaborator" };
    }

    // Update the invite to accepted
    const { error: updateError } = await supabase
      .from("restaurant_collaborators")
      .update({
        user_id: user.user.id,
        status: "accepted",
        accepted_at: new Date().toISOString(),
        invite_code: null, // Clear the code after use
      })
      .eq("id", invite.id);

    if (updateError) {
      logger.error("[Collaborator] Failed to accept invite:", updateError);
      return { success: false, error: "Failed to accept invite" };
    }

    logger.info("[Collaborator] Invite accepted for:", spot.name);
    return { success: true, restaurant_name: spot.name };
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
  diningSpotId: string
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
    const userIds = collaborators.map((c) => c.user_id);
    const { data: profiles } = await supabase
      .from("users_profiles")
      .select("id, full_name, email")
      .in("id", userIds);

    // Map profiles to collaborators
    const profileMap = new Map(profiles?.map((p) => [p.id, p]) || []);

    return collaborators.map((c) => {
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

    // First get collaborations with dining spot info
    const { data: collaborations, error } = await supabase
      .from("restaurant_collaborators")
      .select(
        `
        dining_spot_id,
        dining_spots:dining_spot_id (
          id,
          name,
          owner_id
        )
      `
      )
      .eq("user_id", user.user.id)
      .eq("status", "accepted");

    if (error) {
      logger.error("[Collaborator] Failed to fetch collaborations:", error);
      return [];
    }

    if (!collaborations || collaborations.length === 0) {
      return [];
    }

    // Get owner profiles
    interface CollaborationRow {
      dining_spot_id: string;
      dining_spots: {
        id: string;
        name: string;
        owner_id: string;
      } | null;
    }
    const typedCollaborations = collaborations as unknown as CollaborationRow[];
    const ownerIds = typedCollaborations
      .map((c) => c.dining_spots?.owner_id)
      .filter((id): id is string => Boolean(id));

    const { data: ownerProfiles } = await supabase
      .from("users_profiles")
      .select("id, full_name")
      .in("id", ownerIds);

    const ownerMap = new Map(
      ownerProfiles?.map((p) => [p.id, p.full_name]) || []
    );

    return typedCollaborations.map((c) => ({
      id: c.dining_spots!.id,
      name: c.dining_spots!.name,
      owner_name: ownerMap.get(c.dining_spots!.owner_id) || "Unknown",
    }));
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
  diningSpotId: string
): Promise<{ success: boolean; error?: string }> => {
  try {
    const { data: user } = await supabase.auth.getUser();
    if (!user.user) {
      return { success: false, error: "Not authenticated" };
    }

    // Get the collaborator details
    const { data: collab, error: fetchError } = await supabase
      .from("restaurant_collaborators")
      .select("user_id, invited_by")
      .eq("id", collaboratorId)
      .single();

    if (fetchError || !collab) {
      return { success: false, error: "Collaborator not found" };
    }

    // Get the store owner
    const { data: spot } = await supabase
      .from("dining_spots")
      .select("owner_id")
      .eq("id", diningSpotId)
      .single();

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
  diningSpotId: string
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
      .eq("user_id", user.user.id);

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

// ============================================================================
// Access Check
// ============================================================================

/**
 * Check if current user has access to a dining spot
 */
export const hasStoreAccess = async (
  diningSpotId: string
): Promise<boolean> => {
  try {
    const { data: user } = await supabase.auth.getUser();
    if (!user.user) return false;

    // Check if owner
    const { data: spot } = await supabase
      .from("dining_spots")
      .select("owner_id")
      .eq("id", diningSpotId)
      .single();

    if (spot?.owner_id === user.user.id) return true;

    // Check if collaborator
    const { data: collab } = await supabase
      .from("restaurant_collaborators")
      .select("id")
      .eq("dining_spot_id", diningSpotId)
      .eq("user_id", user.user.id)
      .eq("status", "accepted")
      .single();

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
  for (let i = 0; i < 8; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
};
