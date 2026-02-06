/**
 * Toast Component
 * Modern toast notifications like Instagram, Twitter, TikTok
 * Non-blocking, auto-dismissing feedback messages
 */

import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import React, {
    createContext,
    useCallback,
    useContext,
    useRef,
    useState,
} from "react";
import {
    Dimensions,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    View,
} from "react-native";
import Animated, {
    SlideInUp,
    SlideOutUp,
    useAnimatedStyle,
    useSharedValue,
    withSpring,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// ============================================================================
// Types
// ============================================================================

export type ToastType = "success" | "error" | "info" | "warning";

export interface ToastConfig {
  message: string;
  type?: ToastType;
  duration?: number;
  action?: {
    label: string;
    onPress: () => void;
  };
}

interface ToastItem extends ToastConfig {
  id: string;
}

interface ToastContextValue {
  showToast: (config: ToastConfig) => void;
  hideToast: (id: string) => void;
}

// ============================================================================
// Context
// ============================================================================

const ToastContext = createContext<ToastContextValue | null>(null);

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return context;
};

// ============================================================================
// Toast Item Component
// ============================================================================

const ToastItemComponent: React.FC<{
  toast: ToastItem;
  onDismiss: (id: string) => void;
}> = ({ toast, onDismiss }) => {
  const { theme } = useTheme();
  const translateX = useSharedValue(0);

  const getToastConfig = () => {
    switch (toast.type) {
      case "success":
        return {
          icon: "checkmark-circle" as const,
          bgColor: theme.colors.success,
          iconColor: theme.colors.textInverse,
        };
      case "error":
        return {
          icon: "close-circle" as const,
          bgColor: theme.colors.error,
          iconColor: theme.colors.textInverse,
        };
      case "warning":
        return {
          icon: "warning" as const,
          bgColor: theme.colors.warning,
          iconColor: theme.colors.textInverse,
        };
      case "info":
      default:
        return {
          icon: "information-circle" as const,
          bgColor: theme.colors.surface,
          iconColor: theme.colors.primary,
        };
    }
  };

  const config = getToastConfig();
  const isColoredBg = toast.type && toast.type !== "info";

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  const handleSwipe = () => {
    translateX.value = withSpring(-500, { damping: 15 });
    setTimeout(() => onDismiss(toast.id), 200);
  };

  return (
    <Animated.View
      entering={SlideInUp.duration(200)}
      exiting={SlideOutUp.duration(150)}
      style={[animatedStyle]}
    >
      <Pressable
        onLongPress={handleSwipe}
        style={[
          styles.toastContainer,
          {
            backgroundColor: config.bgColor,
            borderColor: isColoredBg ? "transparent" : theme.colors.border,
            shadowColor: "#000",
          },
        ]}
      >
        <View style={styles.toastContent}>
          <Ionicons
            name={config.icon}
            size={22}
            color={config.iconColor}
            style={styles.toastIcon}
          />
          <Text
            style={[
              styles.toastMessage,
              {
                color: isColoredBg
                  ? theme.colors.textInverse
                  : theme.colors.text,
              },
            ]}
          >
            {toast.message}
          </Text>
        </View>

        {toast.action && (
          <Pressable
            onPress={() => {
              toast.action?.onPress();
              onDismiss(toast.id);
            }}
            style={styles.actionButton}
            hitSlop={8}
          >
            <Text
              style={[
                styles.actionText,
                {
                  color: isColoredBg
                    ? theme.colors.textInverse
                    : theme.colors.primary,
                },
              ]}
            >
              {toast.action.label}
            </Text>
          </Pressable>
        )}
      </Pressable>
    </Animated.View>
  );
};

// ============================================================================
// Toast Provider
// ============================================================================

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const insets = useSafeAreaInsets();
  const timeoutRefs = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map(),
  );

  const hideToast = useCallback((id: string) => {
    const timeout = timeoutRefs.current.get(id);
    if (timeout) {
      clearTimeout(timeout);
      timeoutRefs.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (config: ToastConfig) => {
      const id = Date.now().toString();
      const duration = config.duration ?? 3000;

      // Max 3 toasts visible
      setToasts((prev) => {
        const updated = [{ ...config, id }, ...prev];
        if (updated.length > 3) {
          const removed = updated.pop();
          if (removed) {
            const timeout = timeoutRefs.current.get(removed.id);
            if (timeout) clearTimeout(timeout);
            timeoutRefs.current.delete(removed.id);
          }
        }
        return updated;
      });

      // Auto dismiss
      const timeout = setTimeout(() => hideToast(id), duration);
      timeoutRefs.current.set(id, timeout);
    },
    [hideToast],
  );

  return (
    <ToastContext.Provider value={{ showToast, hideToast }}>
      {children}
      <View
        style={[
          styles.toastWrapper,
          { top: insets.top + (Platform.OS === "android" ? 10 : 0) },
        ]}
        pointerEvents="box-none"
      >
        {toasts.map((toast) => (
          <ToastItemComponent
            key={toast.id}
            toast={toast}
            onDismiss={hideToast}
          />
        ))}
      </View>
    </ToastContext.Provider>
  );
};

// ============================================================================
// Styles
// ============================================================================

const { width } = Dimensions.get("window");

const styles = StyleSheet.create({
  toastWrapper: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 9999,
    gap: 8,
    paddingHorizontal: 16,
  },
  toastContainer: {
    width: width - 32,
    maxWidth: 400,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 5,
  },
  toastContent: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    gap: 10,
  },
  toastIcon: {
    flexShrink: 0,
  },
  toastMessage: {
    fontSize: 14,
    fontWeight: "500",
    flex: 1,
    lineHeight: 20,
  },
  actionButton: {
    marginLeft: 12,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  actionText: {
    fontSize: 14,
    fontWeight: "700",
  },
});
