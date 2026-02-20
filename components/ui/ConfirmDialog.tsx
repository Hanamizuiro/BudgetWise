/**
 * Confirmation Dialog Component
 * Modern confirmation dialogs like Instagram, Twitter
 * Used for destructive or important actions only
 */

import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  ZoomIn,
  ZoomOut,
} from "react-native-reanimated";

// ============================================================================
// Types
// ============================================================================

export interface ConfirmDialogButton {
  text: string;
  onPress?: () => void;
  style?: "default" | "cancel" | "destructive";
}

export interface ConfirmDialogConfig {
  title: string;
  message?: string;
  buttons?: ConfirmDialogButton[];
  icon?: keyof typeof Ionicons.glyphMap;
  variant?: "default" | "destructive" | "warning";
}

interface ConfirmDialogProps extends ConfirmDialogConfig {
  visible: boolean;
  onClose: () => void;
}

// ============================================================================
// Component
// ============================================================================

export default function ConfirmDialog({
  visible,
  title,
  message,
  buttons = [{ text: "OK", style: "default" }],
  icon,
  variant = "default",
  onClose,
}: ConfirmDialogProps) {
  const { theme } = useTheme();
  const isDark = theme.isDark;

  const handleButtonPress = (button: ConfirmDialogButton) => {
    if (button.onPress) {
      button.onPress();
    }
    onClose();
  };

  const getVariantConfig = () => {
    switch (variant) {
      case "destructive":
        return {
          icon: icon || "trash-outline",
          iconColor: theme.colors.error,
          iconBg: theme.colors.error + "15",
        };
      case "warning":
        return {
          icon: icon || "warning-outline",
          iconColor: "#F59E0B",
          iconBg: "#F59E0B15",
        };
      default:
        return {
          icon: icon || "help-circle-outline",
          iconColor: theme.colors.primary,
          iconBg: theme.colors.primary + "15",
        };
    }
  };

  const config = getVariantConfig();

  // Sort buttons: cancel first, then others
  const sortedButtons = [...buttons].sort((a, b) => {
    if (a.style === "cancel") return -1;
    if (b.style === "cancel") return 1;
    return 0;
  });

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <Animated.View
        entering={FadeIn.duration(200)}
        exiting={FadeOut.duration(150)}
        style={[styles.overlay, { backgroundColor: theme.colors.overlay }]}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <Animated.View
          entering={ZoomIn.duration(200).springify().damping(15)}
          exiting={ZoomOut.duration(150)}
          style={[
            styles.dialogContainer,
            {
              backgroundColor: theme.colors.surface,
              borderColor: isDark ? theme.colors.border : "transparent",
              shadowOpacity: isDark ? 0.18 : 0.25,
              elevation: isDark ? 6 : 12,
            },
          ]}
        >
          {/* Icon */}
          <View
            style={[styles.iconContainer, { backgroundColor: config.iconBg }]}
          >
            <Ionicons
              name={config.icon as any}
              size={28}
              color={config.iconColor}
            />
          </View>

          {/* Title */}
          <Text style={[styles.title, { color: theme.colors.text }]}>
            {title}
          </Text>

          {/* Message */}
          {message && (
            <Text
              style={[styles.message, { color: theme.colors.textSecondary }]}
            >
              {message}
            </Text>
          )}

          {/* Buttons */}
          <View style={styles.buttonsContainer}>
            {sortedButtons.map((button, index) => {
              const isDestructive = button.style === "destructive";
              const isCancel = button.style === "cancel";

              return (
                <Pressable
                  key={index}
                  style={({ pressed }) => [
                    styles.button,
                    isCancel && [
                      styles.cancelButton,
                      { borderColor: theme.colors.border },
                    ],
                    !isCancel && {
                      backgroundColor: isDestructive
                        ? theme.colors.error
                        : theme.colors.primary,
                    },
                    pressed && styles.buttonPressed,
                  ]}
                  onPress={() => handleButtonPress(button)}
                >
                  <Text
                    style={[
                      styles.buttonText,
                      {
                        color: isCancel
                          ? theme.colors.text
                          : theme.colors.textInverse,
                      },
                      isCancel && { fontWeight: "500" },
                    ]}
                  >
                    {button.text}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

// ============================================================================
// Hook for easier usage
// ============================================================================

export function useConfirmDialog() {
  const [dialogConfig, setDialogConfig] = React.useState<
    ConfirmDialogProps & { visible: boolean }
  >({
    visible: false,
    title: "",
    message: "",
    buttons: [],
    onClose: () => {},
  });

  const showConfirm = (config: ConfirmDialogConfig) => {
    setDialogConfig({
      ...config,
      visible: true,
      onClose: () => setDialogConfig((prev) => ({ ...prev, visible: false })),
    });
  };

  const hideConfirm = () => {
    setDialogConfig((prev) => ({ ...prev, visible: false }));
  };

  const ConfirmDialogComponent = <ConfirmDialog {...dialogConfig} />;

  return {
    showConfirm,
    hideConfirm,
    ConfirmDialogComponent,
  };
}

// ============================================================================
// Styles
// ============================================================================

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.4)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  dialogContainer: {
    width: "100%",
    maxWidth: 320,
    borderRadius: 16,
    padding: 24,
    alignItems: "center",
    borderWidth: 1,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.25,
        shadowRadius: 24,
      },
      android: {
        elevation: 12,
      },
    }),
  },
  iconContainer: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
  },
  title: {
    fontSize: 18,
    fontWeight: "700",
    textAlign: "center",
    marginBottom: 8,
    letterSpacing: -0.3,
  },
  message: {
    fontSize: 15,
    textAlign: "center",
    lineHeight: 22,
    marginBottom: 24,
  },
  buttonsContainer: {
    flexDirection: "row",
    gap: 12,
    width: "100%",
  },
  button: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelButton: {
    backgroundColor: "transparent",
    borderWidth: 1.5,
  },
  buttonPressed: {
    opacity: 0.8,
    transform: [{ scale: 0.98 }],
  },
  buttonText: {
    fontSize: 15,
    fontWeight: "600",
  },
});
