import { useTheme } from "@/contexts/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Modal, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { ThemedText } from "./ThemedComponents";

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

  const handleButtonPress = (button: AlertButton) => {
    if (button.onPress) {
      button.onPress();
    }
    if (onClose) {
      onClose();
    }
  };

  const getIconForTitle = (
    titleText: string
  ): keyof typeof Ionicons.glyphMap => {
    const lowerTitle = titleText.toLowerCase();
    if (lowerTitle.includes("success")) return "checkmark-circle";
    if (lowerTitle.includes("error") || lowerTitle.includes("failed"))
      return "close-circle";
    if (lowerTitle.includes("warning")) return "warning";
    if (lowerTitle.includes("access denied")) return "lock-closed";
    if (lowerTitle.includes("coming soon")) return "time";
    return "information-circle";
  };

  const getIconColorForTitle = (titleText: string): string => {
    const lowerTitle = titleText.toLowerCase();
    if (lowerTitle.includes("success")) return theme.colors.success;
    if (lowerTitle.includes("error") || lowerTitle.includes("failed"))
      return theme.colors.error;
    if (lowerTitle.includes("warning")) return theme.colors.warning;
    if (lowerTitle.includes("access denied")) return theme.colors.purple;
    return theme.colors.primary;
  };

  const displayIcon = icon || getIconForTitle(title);
  const displayIconColor = iconColor || getIconColorForTitle(title);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <TouchableOpacity
        style={styles.overlay}
        activeOpacity={1}
        onPress={onClose}
      >
        <TouchableOpacity
          activeOpacity={1}
          style={[
            styles.alertContainer,
            { backgroundColor: theme.colors.surface },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          {/* Icon */}
          <View
            style={[
              styles.iconContainer,
              { backgroundColor: displayIconColor + "20" },
            ]}
          >
            <Ionicons name={displayIcon} size={48} color={displayIconColor} />
          </View>

          {/* Title */}
          <ThemedText variant="h3" weight="bold" style={styles.title}>
            {title}
          </ThemedText>

          {/* Message */}
          {message && (
            <ThemedText
              variant="body"
              style={StyleSheet.flatten([
                styles.message,
                { color: theme.colors.textSecondary },
              ])}
            >
              {message}
            </ThemedText>
          )}

          {/* Buttons */}
          <View style={styles.buttonsContainer}>
            {buttons.map((button, index) => {
              const isDestructive = button.style === "destructive";
              const isCancel = button.style === "cancel";

              return (
                <TouchableOpacity
                  key={index}
                  style={[
                    styles.button,
                    isDestructive && { backgroundColor: theme.colors.error },
                    isCancel && [
                      styles.cancelButton,
                      { borderColor: theme.colors.border },
                    ],
                    buttons.length === 1 && styles.singleButton,
                    {
                      backgroundColor: isCancel
                        ? "transparent"
                        : isDestructive
                        ? theme.colors.error
                        : theme.colors.primary,
                    },
                  ]}
                  onPress={() => handleButtonPress(button)}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.buttonText,
                      {
                        color: isCancel ? theme.colors.text : "#FFFFFF",
                        fontWeight: isCancel ? "500" : "600",
                      },
                    ]}
                  >
                    {button.text}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  alertContainer: {
    width: "100%",
    maxWidth: 340,
    borderRadius: 20,
    padding: 24,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
  },
  iconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
  },
  title: {
    textAlign: "center",
    marginBottom: 8,
  },
  message: {
    textAlign: "center",
    marginBottom: 24,
    lineHeight: 22,
  },
  buttonsContainer: {
    flexDirection: "row",
    gap: 12,
    width: "100%",
  },
  button: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 48,
  },
  singleButton: {
    flex: 1,
  },
  destructiveButton: {
    // Color set dynamically via theme.colors.error
  },
  cancelButton: {
    backgroundColor: "transparent",
    borderWidth: 1.5,
  },
  buttonText: {
    fontSize: 16,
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
