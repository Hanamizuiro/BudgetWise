import { handleOAuthCallback } from "@/services/authService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { logger } from "@/utils/logger";
import { useRouter } from "expo-router";
import { useEffect } from "react";
import { ActivityIndicator, View } from "react-native";

/**
 * OAuth Callback Handler
 * This route handles the deep link redirect from Google OAuth
 * URL pattern: budgetwise://auth/callback
 */
export default function OAuthCallbackScreen() {
  const router = useRouter();
  const { theme } = useTheme();

  useEffect(() => {
    const handleCallback = async () => {
      try {
        // Handle the OAuth callback and create user profile if needed
        await handleOAuthCallback();

        // Navigation will be handled automatically by AuthContext
        // which will detect the new session and navigate to (tabs)
      } catch (error) {
        logger.error("[Callback] OAuth callback error:", error);
        // On error, redirect back to login
        router.replace("/(auth)/login");
      }
    };

    handleCallback();
  }, [router]);

  return (
    <View
      style={{
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: theme.colors.background,
      }}
    >
      <ActivityIndicator size="large" color={theme.colors.primary} />
    </View>
  );
}
