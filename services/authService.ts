import type { Session, User } from "@supabase/supabase-js";
import Constants from "expo-constants";
import * as WebBrowser from "expo-web-browser";
import { Platform } from "react-native";
import { TIMING } from "../constants/config";
import { isSessionValid, withTimeout } from "../utils/async";
import { logger } from "../utils/logger";
import { signInWithGoogleNative, signOutFromGoogle } from "./googleSignIn";
import { clearAllCaches } from "./offlineCache";
import { SecureStorageAdapter, secureRemove, secureSet } from "./secureStorage";
import { supabase } from "./supabase";

WebBrowser.maybeCompleteAuthSession();

/**
 * Generate a cryptographically secure random state for OAuth CSRF protection
 */
function generateOAuthState(): string {
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  return Array.from(array, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

export interface AuthResponse {
  user: User | null;
  session: Session | null;
  error: Error | null;
  isCancelled?: boolean;
}

export interface UserProfile {
  id: string;
  email: string;
  full_name?: string;
  avatar_url?: string;
  program?: string | null;
  section?: string | null;
  school_email?: string | null;
  school_email_verified_at?: string | null;
  school_email_pending?: boolean;
  default_budget?: number;
  preferences?: Record<string, any>;
  created_at?: string;
  updated_at?: string;
}

export function isBulsuEmailAddress(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase().endsWith("@ms.bulsu.edu.ph");
}

export function isPickupOrderEligible(
  user: User | null,
  profile: UserProfile | null,
): boolean {
  if (!user) return false;
  const authEmailEligible =
    isBulsuEmailAddress(user.email) && !!user.email_confirmed_at;
  const linkedSchoolEligible = !!profile?.school_email_verified_at;
  return authEmailEligible || linkedSchoolEligible;
}

/**
 * Sign up with email and password
 */
export async function signUp(
  email: string,
  password: string,
  fullName?: string,
): Promise<AuthResponse> {
  try {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
          needs_preferences: true,
        },
        emailRedirectTo: "budgetwise://auth/callback",
      },
    });

    if (error) {
      return { user: null, session: null, error };
    }

    if (data.user && data.session) {
      try {
        if (!data.user.email) {
          return {
            user: data.user,
            session: data.session,
            error: new Error("Signed up, but profile email is unavailable."),
          };
        }

        await supabase.from("users_profiles").insert({
          id: data.user.id,
          email: data.user.email,
          full_name: fullName || "",
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });
      } catch (profileErr) {
        logger.error("[Auth] Profile creation error:", profileErr);
      }
    }

    return {
      user: data.user,
      session: data.session,
      error: null,
    };
  } catch (err) {
    return {
      user: null,
      session: null,
      error: err as Error,
    };
  }
}

/**
 * Sign in with email and password
 */
export async function signIn(
  email: string,
  password: string,
): Promise<AuthResponse> {
  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      if (
        error.message.toLowerCase().includes("email not confirmed") ||
        error.message.toLowerCase().includes("confirm your email")
      ) {
        return {
          user: null,
          session: null,
          error: new Error("Please verify your email before logging in."),
        };
      }
      return { user: null, session: null, error };
    }

    if (data.user && !data.user.email_confirmed_at) {
      await supabase.auth.signOut();
      return {
        user: null,
        session: null,
        error: new Error("Please verify your email before logging in."),
      };
    }

    return {
      user: data.user,
      session: data.session,
      error: null,
    };
  } catch (err) {
    return {
      user: null,
      session: null,
      error: err as Error,
    };
  }
}

/**
 * Sign in with Google
 * On Android & iOS: Uses native Credential Manager (best UX)
 * On Web: Uses browser OAuth (fallback)
 */
export async function signInWithGoogle(): Promise<AuthResponse> {
  // Use native Google Sign-In on Android and iOS for better UX
  if (Platform.OS === "android" || Platform.OS === "ios") {
    logger.log(`[Auth] Using native Google Sign-In for ${Platform.OS}...`);
    const result = await signInWithGoogleNative();
    return {
      user: result.user,
      session: result.session,
      error: result.error,
      isCancelled: result.isCancelled,
    };
  }

  // Fallback to browser OAuth for Web
  try {
    logger.log("[OAuth Browser] Starting Google sign-in...");

    // SECURITY: Generate and store OAuth state in SecureStorage for CSRF protection
    const state = generateOAuthState();
    await secureSet("oauth_state", state);
    logger.log("[OAuth Browser] Generated OAuth state for CSRF protection");

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        // No redirectTo specified - Supabase will use default callback
        skipBrowserRedirect: false,
        queryParams: {
          state, // Include state parameter for CSRF protection
        },
      },
    });

    if (error || !data.url) {
      logger.error("[OAuth Browser] Error getting OAuth URL:", error);
      // Clean up state on error
      await secureRemove("oauth_state");
      return {
        user: null,
        session: null,
        error: error || new Error("No OAuth URL"),
      };
    }

    logger.log("[OAuth Browser] OAuth URL:", data.url);

    // Open browser and let it handle redirect
    const result = await WebBrowser.openAuthSessionAsync(
      data.url,
      undefined, // No redirect URL - use browser's default behavior
    );

    logger.log("[OAuth Browser] Browser result:", result.type);

    if ("url" in result) {
      logger.log("[OAuth Browser] Callback URL:", result.url);
    }

    if (result.type === "cancel") {
      return {
        user: null,
        session: null,
        error: new Error("Sign in cancelled"),
      };
    }

    if (result.type === "dismiss") {
      return {
        user: null,
        session: null,
        error: new Error("Sign in dismissed"),
      };
    }

    // Extract tokens from callback URL
    if (result.type === "success" && "url" in result) {
      logger.log("[OAuth] Success! Extracting tokens...");

      const url = result.url;
      let params = new URLSearchParams();

      // Try hash fragment first
      if (url.includes("#")) {
        const hash = url.split("#")[1];
        params = new URLSearchParams(hash);
      }
      // Try query string
      else if (url.includes("?")) {
        const query = url.split("?")[1];
        params = new URLSearchParams(query);
      }

      const access_token = params.get("access_token");
      const refresh_token = params.get("refresh_token");

      logger.log("[OAuth] Tokens found:", {
        hasAccessToken: !!access_token,
        hasRefreshToken: !!refresh_token,
      });

      if (access_token && refresh_token) {
        const { data: sessionData, error: sessionError } =
          await supabase.auth.setSession({
            access_token,
            refresh_token,
          });

        if (sessionError) {
          logger.error("[OAuth] Session error:", sessionError);
          return {
            user: null,
            session: null,
            error: sessionError,
          };
        }

        if (sessionData.session) {
          logger.log("[OAuth] Session created! Creating profile...");
          await createOAuthProfile(sessionData.session.user);

          return {
            user: sessionData.session.user,
            session: sessionData.session,
            error: null,
          };
        }
      }
    }

    // Fallback: wait and check session
    logger.log("[OAuth] Waiting for session...");
    await new Promise((resolve) =>
      setTimeout(resolve, TIMING.OAUTH_SESSION_WAIT),
    );

    const { data: sessionData } = await supabase.auth.getSession();

    if (sessionData.session) {
      logger.log("[OAuth] Session detected! Creating profile...");
      await createOAuthProfile(sessionData.session.user);

      return {
        user: sessionData.session.user,
        session: sessionData.session,
        error: null,
      };
    }

    logger.error("[OAuth] No session created");
    return {
      user: null,
      session: null,
      error: new Error("Could not create session. Please try again."),
    };
  } catch (err) {
    logger.error("[OAuth] Exception:", err);
    return {
      user: null,
      session: null,
      error: err as Error,
    };
  }
}

/**
 * Create or update user profile for OAuth users
 */
async function createOAuthProfile(user: User): Promise<void> {
  try {
    await supabase.from("users_profiles").upsert(
      {
        id: user.id,
        email: user.email || "",
        full_name:
          user.user_metadata?.full_name || user.user_metadata?.name || "",
        avatar_url:
          user.user_metadata?.avatar_url || user.user_metadata?.picture || "",
        updated_at: new Date().toISOString(),
      },
      {
        onConflict: "id",
        ignoreDuplicates: false,
      },
    );
  } catch (err) {
    logger.error("[Profile] Profile creation error:", err);
  }
}

/**
 * Handle OAuth callback from deep link
 * Creates user profile if needed after successful OAuth authentication
 */
export async function handleOAuthCallback(): Promise<void> {
  try {
    logger.log("[OAuth Callback] Processing OAuth callback...");

    // Get current session (should be set by deep link handler in _layout.tsx)
    const {
      data: { session },
      error,
    } = await supabase.auth.getSession();

    if (error) {
      logger.error("[OAuth Callback] Error getting session:", error);
      throw error;
    }

    if (!session) {
      logger.warn("[OAuth Callback] No session found");
      throw new Error("No active session");
    }

    logger.log("[OAuth Callback] Session found, creating/updating profile...");

    // Create or update user profile
    await createOAuthProfile(session.user);

    logger.log("[OAuth Callback] Profile created/updated successfully");
  } catch (err) {
    logger.error("[OAuth Callback] Error:", err);
    throw err;
  }
}

/**
 * Sign out
 * Clears all cached data and signs out from Supabase
 */
export async function signOut(): Promise<{ error: Error | null }> {
  try {
    logger.log("[Auth] Signing out...");

    // Clear all offline cached data
    logger.log("[Auth] Clearing offline cache...");
    await clearAllCaches();

    // Sign out from Google if on Android (to clear cached account)
    if (Platform.OS === "android") {
      logger.log("[Auth] Signing out from Google...");
      await signOutFromGoogle();
    }

    // Sign out from Supabase
    const { error } = await supabase.auth.signOut();

    logger.log("[Auth] Sign out complete");
    return { error };
  } catch (err) {
    logger.error("[Auth] Sign out error:", err);
    return { error: err as Error };
  }
}

/**
 * Get current session with automatic token refresh retry
 * If the session is expired or about to expire, attempts to refresh the token
 * with exponential backoff before giving up
 */
export async function getCurrentSession(): Promise<Session | null> {
  try {
    let { data, error } = await safeGetSession();

    if (error && isAuthJsonParseError(error)) {
      logger.warn(
        "[Auth] Corrupt persisted session detected, clearing auth storage and retrying...",
        error,
      );
      await clearCorruptAuthStorage();
      const retry = await safeGetSession();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      // IMPORTANT: Do NOT sign out on transient errors (timeouts, network blips).
      // Only clear session for definitively invalid/corrupt sessions.
      const errorMessage = error?.message || "";
      const isTransient =
        errorMessage.includes("timed out") ||
        errorMessage.includes("network") ||
        errorMessage.includes("Network") ||
        errorMessage.includes("fetch") ||
        errorMessage.includes("ECONNREFUSED") ||
        errorMessage.includes("ETIMEDOUT");

      if (isTransient) {
        logger.warn(
          "[Auth] Transient error getting session (keeping local session):",
          errorMessage,
        );
        // Return the session from data if available, even with error
        return data?.session ?? null;
      }

      logger.error("[Auth] Non-transient error getting session:", error);
      try {
        await supabase.auth.signOut({ scope: "local" });
      } catch (signOutErr) {
        logger.warn(
          "[Auth] Local signOut failed after session error:",
          signOutErr,
        );
      }
      return null;
    }

    // Validate session hasn't expired
    if (data.session && !isSessionValid(data.session.expires_at)) {
      logger.warn("[Auth] Session expired, attempting token refresh...");

      // Attempt to refresh the token with retry logic
      const refreshedSession = await refreshSessionWithRetry(
        data.session.refresh_token,
      );
      if (refreshedSession) {
        return refreshedSession;
      }

      // Refresh failed — but DON'T destroy the session if we still have a
      // refresh token. The failure may be transient (network). Return the
      // stale session so the user stays logged in; Supabase's auto-refresh
      // will recover when connectivity returns.
      if (data.session.refresh_token) {
        logger.warn(
          "[Auth] Token refresh failed but refresh_token exists, keeping session for auto-refresh recovery",
        );
        return data.session;
      }

      // No refresh token at all — truly invalid
      logger.warn(
        "[Auth] Token refresh failed and no refresh_token, clearing session",
      );
      await supabase.auth.signOut({ scope: "local" });
      return null;
    }

    // Proactively refresh if session expires within 5 minutes
    if (data.session?.expires_at) {
      const expiresAt = data.session.expires_at * 1000; // Convert to ms
      const fiveMinutes = 5 * 60 * 1000;
      if (expiresAt - Date.now() < fiveMinutes) {
        logger.log("[Auth] Session expiring soon, proactively refreshing...");
        // Fire-and-forget refresh - don't block the current request
        supabase.auth.refreshSession().catch((err) => {
          logger.warn("[Auth] Proactive refresh failed (non-critical):", err);
        });
      }
    }

    return data.session;
  } catch (err) {
    logger.error("[Auth] Error getting session:", err);

    if (isAuthJsonParseError(err)) {
      try {
        await clearCorruptAuthStorage();
      } catch (clearErr) {
        logger.error("[Auth] Failed to clear corrupt auth storage:", clearErr);
      }
      // Only sign out for corrupt storage — this is NOT transient
      try {
        await supabase.auth.signOut({ scope: "local" });
      } catch (signOutErr) {
        logger.error("[Auth] Error clearing session:", signOutErr);
      }
      return null;
    }

    // For all other errors (timeouts, network), do NOT destroy the local session.
    // The user should stay logged in; auto-refresh will recover.
    logger.warn(
      "[Auth] Transient error in getCurrentSession, preserving local session",
    );
    return null;
  }
}

/**
 * Refresh session with exponential backoff retry
 * Attempts up to 3 times before giving up
 */
async function refreshSessionWithRetry(
  refreshToken: string,
  maxRetries: number = 3,
): Promise<Session | null> {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const { data, error } = await withTimeout(
        supabase.auth.refreshSession({ refresh_token: refreshToken }),
        TIMING.API_TIMEOUT,
        "Token refresh timed out",
      );

      if (!error && data.session) {
        logger.log(`[Auth] Token refreshed successfully on attempt ${attempt}`);
        return data.session;
      }

      if (error) {
        // Don't retry on auth errors that indicate invalid refresh token
        if (
          error.message?.includes("Invalid Refresh Token") ||
          error.message?.includes("refresh_token_not_found") ||
          error.status === 401
        ) {
          logger.warn("[Auth] Refresh token is invalid, cannot retry");
          return null;
        }
        logger.warn(`[Auth] Refresh attempt ${attempt} failed:`, error.message);
      }
    } catch (err) {
      logger.warn(`[Auth] Refresh attempt ${attempt} error:`, err);
    }

    // Exponential backoff with jitter before next retry
    if (attempt < maxRetries) {
      const delay = Math.min(
        1000 * Math.pow(2, attempt - 1) + Math.random() * 500,
        5000,
      );
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }

  return null;
}

function getSupabaseProjectRef(): string | null {
  try {
    const rawUrl = Constants.expoConfig?.extra?.EXPO_PUBLIC_SUPABASE_URL || "";
    if (!rawUrl) return null;
    const hostname = new URL(rawUrl).hostname;
    const [projectRef] = hostname.split(".");
    return projectRef || null;
  } catch {
    return null;
  }
}

function getAuthStorageKeys(): string[] {
  const keys = new Set<string>(["supabase.auth.token", "supabase-auth-token"]);

  const projectRef = getSupabaseProjectRef();
  if (projectRef) {
    keys.add(`sb-${projectRef}-auth-token`);
    keys.add(`sb-${projectRef}-auth-token-code-verifier`);
  }

  return Array.from(keys);
}

function isAuthJsonParseError(error: unknown): boolean {
  const message =
    error instanceof Error
      ? `${error.name}: ${error.message}`
      : typeof error === "string"
        ? error
        : JSON.stringify(error);

  const normalized = message.toLowerCase();
  return (
    normalized.includes("json parse error") ||
    normalized.includes("unexpected character") ||
    normalized.includes("authunknownerror")
  );
}

async function clearCorruptAuthStorage(): Promise<void> {
  const keys = getAuthStorageKeys();
  await Promise.all(keys.map((key) => SecureStorageAdapter.removeItem(key)));
  logger.warn("[Auth] Cleared potentially corrupt auth storage keys:", keys);
}

async function safeGetSession(): Promise<{
  data: { session: Session | null };
  error: Error | null;
}> {
  try {
    const { data, error } = await withTimeout(
      supabase.auth.getSession(),
      TIMING.API_TIMEOUT,
      "Session fetch timed out",
    );
    return { data, error: error || null };
  } catch (error) {
    return {
      data: { session: null },
      error: error as Error,
    };
  }
}

/**
 * Get current user
 */
export async function getCurrentUser(): Promise<User | null> {
  try {
    const { data, error } = await withTimeout(
      supabase.auth.getUser(),
      TIMING.API_TIMEOUT,
      "User fetch timed out",
    );

    if (error) {
      logger.error("[Auth] Error getting user:", error);
      return null;
    }
    return data.user;
  } catch (err) {
    logger.error("[Auth] Error getting user:", err);
    return null;
  }
}

/**
 * Get user profile
 */
export async function getUserProfile(
  userId: string,
): Promise<UserProfile | null> {
  try {
    const result = await withTimeout(
      Promise.resolve(
        supabase
          .from("users_profiles")
          .select("*")
          .eq("id", userId)
          .maybeSingle<UserProfile>(),
      ),
      TIMING.API_TIMEOUT,
      "Profile fetch timed out",
    );

    if (result.error) {
      // Provide more detailed error information
      const errorDetails = {
        message: result.error.message || "Unknown error",
        code: result.error.code,
        details: result.error.details,
        hint: result.error.hint,
      };
      logger.error("[Auth] Error getting user profile:", errorDetails);
      return null;
    }

    // Profile may not exist yet for new users (OAuth users especially)
    if (!result.data) {
      logger.warn("[Auth] No profile found for user - may need to create one");
    }

    return result.data;
  } catch (err: any) {
    // Handle timeout and network errors gracefully
    const errorMessage = err?.message || "Unknown error";
    if (errorMessage.includes("timed out")) {
      logger.warn("[Auth] Profile fetch timed out - user may be offline");
    } else {
      logger.error("[Auth] Error getting user profile:", {
        message: errorMessage,
      });
    }
    return null;
  }
}

/**
 * Update user profile
 */
export async function updateUserProfile(
  userId: string,
  updates: Partial<UserProfile>,
): Promise<{ error: Error | null }> {
  try {
    const { error } = await supabase
      .from("users_profiles")
      .update({
        ...updates,
        updated_at: new Date().toISOString(),
      })
      .eq("id", userId);

    return { error };
  } catch (err) {
    return { error: err as Error };
  }
}

/**
 * Reset password (send reset email)
 */
export async function resetPassword(
  email: string,
): Promise<{ error: Error | null }> {
  try {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: "budgetwise://auth/callback",
    });
    return { error };
  } catch (err) {
    return { error: err as Error };
  }
}

/**
 * Update password (after reset link is clicked)
 */
export async function updatePassword(
  newPassword: string,
): Promise<{ error: Error | null }> {
  try {
    const { error } = await supabase.auth.updateUser({
      password: newPassword,
    });

    if (error) {
      logger.error("[Auth] Password update error:", error);
      return { error };
    }

    return { error: null };
  } catch (err) {
    logger.error("[Auth] Unexpected error in updatePassword:", err);
    return { error: err as Error };
  }
}

/**
 * Reauthenticate user with password (required before sensitive operations)
 */
export async function reauthenticateWithPassword(
  email: string,
  password: string,
): Promise<{ success: boolean; error: Error | null }> {
  try {
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      return { success: false, error };
    }

    return { success: true, error: null };
  } catch (err) {
    return { success: false, error: err as Error };
  }
}

/**
 * Delete user account (permanently)
 */
export async function deleteUserAccount(
  userId: string,
): Promise<{ error: Error | null }> {
  try {
    // Delete user profile
    const { error: profileError } = await supabase
      .from("users_profiles")
      .delete()
      .eq("id", userId);

    if (profileError) {
      logger.error("[Auth] Error deleting user profile:", profileError);
      return { error: profileError };
    }

    // Delete auth user (this will cascade delete related data due to RLS policies)
    const { error: authError } = await supabase.rpc("delete_user");

    if (authError) {
      logger.error("[Auth] Error deleting auth user:", authError);
      return { error: authError };
    }

    // Sign out after deletion
    await signOut();

    return { error: null };
  } catch (err) {
    logger.error("[Auth] Unexpected error in deleteUserAccount:", err);
    return { error: err as Error };
  }
}
