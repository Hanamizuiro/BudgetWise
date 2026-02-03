import { ThemedView } from "@/components/ui";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { useEffect } from "react";
import { ActivityIndicator, StyleSheet } from "react-native";

/**
 * Root index route - serves as the entry point for the app
 * Immediately redirects to appropriate route based on navigation logic in _layout.tsx
 */
export default function Index() {
  const { theme } = useTheme();

  useEffect(() => {
    // The _layout.tsx navigation guards will handle the actual routing
    // This component just provides a valid initial route
    // Typically redirects to:
    // - /(onboarding) if first time user
    // - /(auth)/login if onboarding completed but not logged in
    // - /(tabs)/SetPreferences if logged in but preferences not completed
    // - /(tabs) if fully set up
  }, []);

  return (
    <ThemedView style={styles.container}>
      <ActivityIndicator size="large" color={theme.colors.primary} />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
});
