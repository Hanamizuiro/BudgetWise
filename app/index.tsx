import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

/**
 * Root index route - serves as the entry point for the app
 * Immediately redirects to appropriate route based on navigation logic in _layout.tsx
 */
export default function Index() {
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
    <View style={styles.container}>
      <ActivityIndicator size="large" color="#4CAF50" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
});
