import { Database } from "@/types/database";
import { createClient } from "@supabase/supabase-js";
import Constants from "expo-constants";
import "react-native-get-random-values";
import "react-native-url-polyfill/auto";
import { logger } from "../utils/logger";
import { SecureStorageAdapter } from "./secureStorage";

// Get environment variables from app.config.js extra
const supabaseUrl = Constants.expoConfig?.extra?.EXPO_PUBLIC_SUPABASE_URL || "";
const supabaseAnonKey =
  Constants.expoConfig?.extra?.EXPO_PUBLIC_SUPABASE_ANON_KEY || "";

// Check for missing configuration
if (!supabaseUrl || !supabaseAnonKey) {
  const missingVars: string[] = [];
  if (!supabaseUrl) missingVars.push("EXPO_PUBLIC_SUPABASE_URL");
  if (!supabaseAnonKey) missingVars.push("EXPO_PUBLIC_SUPABASE_ANON_KEY");

  const errorMsg =
    `Missing critical Supabase configuration: ${missingVars.join(", ")}. ` +
    "Please check environment variables in .env.local (or EAS Secrets for production builds).";

  logger.error("[Supabase] Configuration Error:", errorMsg);

  // NOTE: We intentionally do NOT throw here. A module-level throw crashes the
  // entire JS bundle and leaves the native splash screen stuck forever with no
  // visible error. Instead we log the error and create a client with empty
  // strings — the first network call will fail with a clear Supabase error,
  // and the AuthContext will handle it gracefully (isLoading → false, no session).
  if (__DEV__) {
    console.error("⚠️  " + errorMsg);
  }
}

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
  auth: {
    // Use SecureStorageAdapter instead of AsyncStorage for better security
    // This stores auth tokens in Keychain (iOS) or Keystore (Android)
    storage: SecureStorageAdapter,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true, // Changed to true to handle OAuth redirects
  },
});
