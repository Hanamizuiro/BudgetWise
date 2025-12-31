import { Colors } from "@/constants/theme.config";
import { logger } from "@/utils/logger";
import React, { Component, ErrorInfo, ReactNode } from "react";
import {
  Appearance,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

/**
 * Get current theme colors based on system preference
 * ErrorBoundary is a class component so we check system preference directly
 */
const getThemeColors = () => {
  const colorScheme = Appearance.getColorScheme();
  return colorScheme === "dark" ? Colors.dark : Colors.light;
};

/**
 * Error Boundary Component
 * Catches React component errors and prevents app crashes
 * Industry standard: Used by Instagram, Twitter, TikTok for crash prevention
 */
class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    // ALWAYS log the error details for debugging
    logger.error("[ErrorBoundary] Caught error:", error);
    logger.error("[ErrorBoundary] Error message:", error.message);
    logger.error("[ErrorBoundary] Error stack:", error.stack);
    logger.error("[ErrorBoundary] Component stack:", errorInfo.componentStack);

    // Log in a format that's easy to find in production logs
    console.error("🚨 CRASH DETECTED 🚨");
    console.error("Error:", error.message);
    console.error("Stack:", error.stack);

    // TODO: Send to crash reporting service (e.g., Sentry, Firebase Crashlytics)
    // This should be implemented when adding production monitoring
    if (!__DEV__) {
      // Example: Sentry.captureException(error, { extra: errorInfo });
    }
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      // Use custom fallback if provided
      if (this.props.fallback) {
        return this.props.fallback;
      }

      // Get theme colors at render time
      const colors = getThemeColors();

      // Default error UI with theme support
      return (
        <View
          style={[styles.container, { backgroundColor: colors.background }]}
        >
          <Text style={styles.emoji}>😕</Text>
          <Text style={[styles.title, { color: colors.text }]}>
            Something went wrong
          </Text>
          <Text style={[styles.message, { color: colors.textSecondary }]}>
            We encountered an unexpected error. Please try restarting the app.
          </Text>
          {this.state.error && (
            <Text style={[styles.errorDetails, { color: colors.textTertiary }]}>
              Error: {this.state.error.message}
            </Text>
          )}
          <TouchableOpacity
            style={[styles.button, { backgroundColor: colors.primary }]}
            onPress={this.handleReset}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Try again to recover from error"
          >
            <Text style={[styles.buttonText, { color: colors.textInverse }]}>
              Try Again
            </Text>
          </TouchableOpacity>
        </View>
      );
    }

    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  emoji: {
    fontSize: 64,
    marginBottom: 16,
  },
  title: {
    fontSize: 24,
    fontWeight: "bold",
    marginBottom: 10,
    textAlign: "center",
  },
  message: {
    fontSize: 16,
    textAlign: "center",
    marginBottom: 30,
    lineHeight: 24,
    paddingHorizontal: 20,
  },
  errorDetails: {
    fontSize: 12,
    textAlign: "center",
    marginBottom: 20,
    fontFamily: "monospace",
    paddingHorizontal: 20,
  },
  button: {
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 12,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: "600",
  },
});

export default ErrorBoundary;
