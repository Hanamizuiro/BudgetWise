import { logger } from "@/utils/logger";
import { Json } from "@/types/database";
import { sanitizeInput } from "@/utils/security";
import { optimizeImageForUpload } from "@/utils/imagePipeline";
import * as ImagePicker from "expo-image-picker";
import { isOnline } from "./networkDetector";
import { supabase } from "./supabase";

// Network check helper
const requireOnline = (operation: string): Error | null => {
  if (!isOnline()) {
    return new Error(
      `Cannot ${operation} while offline. Please check your connection.`,
    );
  }
  return null;
};

export type UserProfile = {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  program?: string | null;
  section?: string | null;
  default_budget: number | null;
  preferences: Record<string, any>;
  created_at: string;
  updated_at: string;
};

export type UpdateProfileData = {
  full_name?: string;
  avatar_url?: string;
  program?: string;
  section?: string;
  default_budget?: number;
  preferences?: Record<string, any>;
};

function mapUserProfile(data: {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  program: string | null;
  section: string | null;
  created_at: string;
  updated_at: string;
  default_budget?: number | null;
  preferences?: Json | null;
}): UserProfile {
  return {
    id: data.id,
    email: data.email,
    full_name: data.full_name,
    avatar_url: data.avatar_url,
    program: data.program,
    section: data.section,
    default_budget: data.default_budget ?? null,
    preferences:
      data.preferences &&
      typeof data.preferences === "object" &&
      !Array.isArray(data.preferences)
        ? (data.preferences as Record<string, any>)
        : {},
    created_at: data.created_at,
    updated_at: data.updated_at,
  };
}

export const updateProfile = async (
  userId: string,
  updates: UpdateProfileData,
): Promise<{ data: UserProfile | null; error: Error | null }> => {
  // Check network connectivity first
  const offlineError = requireOnline("update profile");
  if (offlineError) return { data: null, error: offlineError };

  try {
    // Sanitize string inputs before database update
    const sanitizedUpdates: UpdateProfileData = {
      ...updates,
      full_name: updates.full_name
        ? sanitizeInput(updates.full_name, { maxLength: 100 })
        : updates.full_name,
      program: updates.program
        ? sanitizeInput(updates.program, { maxLength: 120 })
        : updates.program,
      section: updates.section
        ? sanitizeInput(updates.section, { maxLength: 120 })
        : updates.section,
    };

    const { data, error } = await supabase
      .from("users_profiles")
      .update(sanitizedUpdates)
      .eq("id", userId)
      .select()
      .maybeSingle();

    if (error) {
      logger.error("[Profile] Error updating profile:", error);
      return { data: null, error: new Error(error.message) };
    }

    if (!data) {
      return { data: null, error: new Error("Profile not found") };
    }

    return { data: mapUserProfile(data), error: null };
  } catch (error) {
    logger.error("[Profile] Unexpected error updating profile:", error);
    return {
      data: null,
      error:
        error instanceof Error ? error : new Error("Failed to update profile"),
    };
  }
};

export const uploadAvatar = async (
  userId: string,
  imageUri: string,
): Promise<{ url: string | null; error: Error | null }> => {
  // Check network connectivity first
  const offlineError = requireOnline("upload avatar");
  if (offlineError) return { url: null, error: offlineError };

  try {
    const optimized = await optimizeImageForUpload(imageUri, "avatar");

    const response = await fetch(optimized.uri);
    const blob = await response.blob();
    const arrayBuffer = await new Response(blob).arrayBuffer();
    const fileName = `${userId}/${Date.now()}.${optimized.extension}`;

    const { data: uploadData, error: uploadError } = await supabase.storage
      .from("avatars")
      .upload(fileName, arrayBuffer, {
        contentType: optimized.mimeType,
        upsert: true,
      });

    if (uploadError) {
      logger.error("[Profile] Error uploading avatar:", uploadError);
      return { url: null, error: new Error(uploadError.message) };
    }

    const { data: publicUrlData } = supabase.storage
      .from("avatars")
      .getPublicUrl(uploadData.path);

    return { url: publicUrlData.publicUrl, error: null };
  } catch (error) {
    logger.error("[Profile] Unexpected error uploading avatar:", error);
    return {
      url: null,
      error:
        error instanceof Error ? error : new Error("Failed to upload avatar"),
    };
  }
};

export const pickAndUploadAvatar = async (
  userId: string,
): Promise<{
  url: string | null;
  error: Error | null;
  cancelled?: boolean;
}> => {
  try {
    const permissionResult =
      await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permissionResult.granted) {
      return {
        url: null,
        error: new Error("Permission to access media library is required"),
      };
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });

    if (result.canceled) {
      // Return cancelled flag instead of error for user-initiated cancellation
      return { url: null, error: null, cancelled: true };
    }

    const imageUri = result.assets[0].uri;
    return await uploadAvatar(userId, imageUri);
  } catch (error) {
    logger.error("[Profile] Unexpected error picking/uploading avatar:", error);
    return {
      url: null,
      error:
        error instanceof Error
          ? error
          : new Error("Failed to pick/upload avatar"),
    };
  }
};

export const deleteAvatar = async (
  avatarUrl: string,
): Promise<{ error: Error | null }> => {
  // Check network connectivity first
  const offlineError = requireOnline("delete avatar");
  if (offlineError) return { error: offlineError };

  try {
    const path = avatarUrl.split("/avatars/")[1];

    if (!path) {
      return { error: new Error("Invalid avatar URL") };
    }

    const { error } = await supabase.storage.from("avatars").remove([path]);

    if (error) {
      logger.error("[Profile] Error deleting avatar:", error);
      return { error: new Error(error.message) };
    }

    return { error: null };
  } catch (error) {
    logger.error("[Profile] Unexpected error deleting avatar:", error);
    return {
      error:
        error instanceof Error ? error : new Error("Failed to delete avatar"),
    };
  }
};

export const updateDefaultBudget = async (
  userId: string,
  budget: number,
): Promise<{ error: Error | null }> => {
  // Check network connectivity first
  const offlineError = requireOnline("update budget");
  if (offlineError) return { error: offlineError };

  try {
    const { error } = await supabase
      .from("users_profiles")
      .update({ default_budget: budget })
      .eq("id", userId);

    if (error) {
      logger.error("[Profile] Error updating default budget:", error);
      return { error: new Error(error.message) };
    }

    return { error: null };
  } catch (error) {
    logger.error("[Profile] Unexpected error updating default budget:", error);
    return {
      error:
        error instanceof Error
          ? error
          : new Error("Failed to update default budget"),
    };
  }
};

export const updatePreferences = async (
  userId: string,
  preferences: Record<string, any>,
): Promise<{ error: Error | null }> => {
  // Check network connectivity first
  const offlineError = requireOnline("update preferences");
  if (offlineError) return { error: offlineError };

  try {
    const { error } = await supabase
      .from("users_profiles")
      .update({ preferences: preferences as Json })
      .eq("id", userId);

    if (error) {
      logger.error("[Profile] Error updating preferences:", error);
      return { error: new Error(error.message) };
    }

    return { error: null };
  } catch (error) {
    logger.error("[Profile] Unexpected error updating preferences:", error);
    return {
      error:
        error instanceof Error
          ? error
          : new Error("Failed to update preferences"),
    };
  }
};

export const getProfile = async (
  userId: string,
): Promise<{ data: UserProfile | null; error: Error | null }> => {
  try {
    const { data, error } = await supabase
      .from("users_profiles")
      .select("*")
      .eq("id", userId)
      .maybeSingle();

    if (error) {
      logger.error("[Profile] Error fetching profile:", error);
      return { data: null, error: new Error(error.message) };
    }

    return { data: data ? mapUserProfile(data) : null, error: null };
  } catch (error) {
    logger.error("[Profile] Unexpected error fetching profile:", error);
    return {
      data: null,
      error:
        error instanceof Error ? error : new Error("Failed to fetch profile"),
    };
  }
};
