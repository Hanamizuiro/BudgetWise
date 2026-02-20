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
  LinearTransition,
} from "react-native-reanimated";

export interface AlertButton {
  text: string;
  onPress?: () => void;
  style?: "default" | "cancel" | "destructive";
}

interface CustomAlertProps {
  visible: boolean;
  title: string;
  message?: string;
  buttons?: AlertButton[];
  icon?: keyof typeof Ionicons.glyphMap;
  iconColor?: string;
  onClose?: () => void;
}

export default function CustomAlert({
  visible,
  title,
  message,
  buttons = [{ text: "OK", style: "default" }],
  icon,
  iconColor,
  onClose,
}: CustomAlertProps) {
  const { theme } = useTheme();
  const isDark = theme.isDark;

  const handleButtonPress = (button: AlertButton) => {
    if (button.onPress) {
      button.onPress();
    }
    if (onClose) {
      onClose();
    }
  };

  const getIconForTitle = (
    titleText: string,
  ): keyof typeof Ionicons.glyphMap => {
    const lowerTitle = titleText.toLowerCase();
    if (lowerTitle.includes("success") || lowerTitle.includes("welcome"))
      return "checkmark-circle";
    if (lowerTitle.includes("error") || lowerTitle.includes("failed"))
      return "close-circle";
    if (lowerTitle.includes("warning")) return "warning";
    if (lowerTitle.includes("access denied") || lowerTitle.includes("sign in"))
      return "lock-closed";
    if (lowerTitle.includes("coming soon")) return "time";
    if (lowerTitle.includes("delete") || lowerTitle.includes("remove"))
      return "trash-outline";
    if (lowerTitle.includes("confirm")) return "help-circle-outline";
    return "information-circle";
  };

  const getIconColorForTitle = (titleText: string): string => {
    const lowerTitle = titleText.toLowerCase();
    if (lowerTitle.includes("success") || lowerTitle.includes("welcome"))
      return theme.colors.success;
    if (lowerTitle.includes("error") || lowerTitle.includes("failed"))
      return theme.colors.error;
    if (lowerTitle.includes("warning")) return theme.colors.warning;
    if (lowerTitle.includes("delete") || lowerTitle.includes("remove"))
      return theme.colors.error;
    return theme.colors.primary;
  };

  const displayIcon = icon || getIconForTitle(title);
  const displayIconColor = iconColor || getIconColorForTitle(title);

  // Sort buttons: cancel first (left), action buttons after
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
        entering={FadeIn.duration(150)}
        exiting={FadeOut.duration(100)}
        style={[styles.overlay, { backgroundColor: theme.colors.overlay }]}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <Animated.View
          entering={FadeIn.duration(150).withInitialValues({ opacity: 0 })}
          exiting={FadeOut.duration(100)}
          layout={LinearTransition.duration(150)}
          style={[
            styles.alertContainer,
            {
              backgroundColor: theme.colors.surface,
              borderColor: isDark ? theme.colors.border : "transparent",
              shadowColor: theme.colors.shadow || "#000",
              shadowOpacity: isDark ? 0.18 : 0.25,
              elevation: isDark ? 6 : 12,
            },
          ]}
        >
          {/* Icon */}
          <View
            style={[
              styles.iconContainer,
              { backgroundColor: displayIconColor + "15" },
            ]}
          >
            <Ionicons name={displayIcon} size={28} color={displayIconColor} />
          </View>

          {/* Title */}
          <Text style={[styles.title, { color: theme.colors.text }]}>
            {title}
          </Text>

          {/* Message */}
          {message ? (
            <Text
              style={[styles.message, { color: theme.colors.textSecondary }]}
            >
              {message}
            </Text>
          ) : null}

          {/* Buttons */}
          <View
            style={[
              styles.buttonsContainer,
              sortedButtons.length > 2 && styles.buttonsContainerVertical,
            ]}
          >
            {sortedButtons.map((button, index) => {
              const isDestructive = button.style === "destructive";
              const isCancel = button.style === "cancel";

              return (
                <Pressable
                  key={index}
                  style={({ pressed }) => [
                    styles.button,
                    sortedButtons.length > 2 && styles.buttonFullWidth,
                    isCancel && [
                      styles.cancelButton,
                      { borderColor: theme.colors.border },
                    ],
                    !isCancel && {
                      backgroundColor: isDestructive
                        ? theme.colors.error
                        : theme.colors.primary,
                    },
                    sortedButtons.length === 1 && styles.singleButton,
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
                        fontWeight: isCancel ? "500" : "600",
                      },
                    ]}
                    numberOfLines={1}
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

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "transparent",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  alertContainer: {
    width: "100%",
    maxWidth: 320,
    borderRadius: 16,
    padding: 24,
    alignItems: "center",
    borderWidth: 1,
    ...Platform.select({
      ios: {
        shadowColor: "transparent",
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
  buttonsContainerVertical: {
    flexDirection: "column",
    gap: 8,
  },
  button: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonFullWidth: {
    flex: 0,
    width: "100%",
  },
  singleButton: {
    flex: 1,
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

// Hook for easier usage
export function useCustomAlert() {
  const [alertConfig, setAlertConfig] = React.useState<
    CustomAlertProps & { visible: boolean }
  >({
    visible: false,
    title: "",
    message: "",
    buttons: [],
  });

  const showAlert = (config: Omit<CustomAlertProps, "visible" | "onClose">) => {
    setAlertConfig({ ...config, visible: true });
  };

  const hideAlert = () => {
    setAlertConfig((prev) => ({ ...prev, visible: false }));
  };

  const AlertComponent = <CustomAlert {...alertConfig} onClose={hideAlert} />;

  return {
    showAlert,
    hideAlert,
    AlertComponent,
  };
}
