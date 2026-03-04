/**
 * LiveOrderBanner
 *
 * Premium animated notification banner for live order alerts.
 * Inspired by Instagram / Uber Eats / TikTok push-style banners:
 *
 *  - Spring-physics entrance from top (MotionTokens spring)
 *  - Swipe-to-dismiss gesture with velocity tracking
 *  - Auto-dismiss countdown progress bar
 *  - Haptic feedback on appearance
 *  - Rich layout: icon · customer name · item summary · amount · action
 *  - Glassmorphism surface with elevation shadows
 *  - Queue management: max 1 visible, FIFO for remaining
 */

import {
  createElevationShadows,
  DesignTokens,
  MotionTokens,
} from "@/constants/designTokens";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// ════════════════════════════════════════════════════════════════════════════
// Types
// ════════════════════════════════════════════════════════════════════════════

export interface LiveOrderBannerData {
  id: string;
  customerName: string;
  itemsCount: number | null;
  totalAmount: number | null;
  orderId: string;
  groupedCount?: number; // > 1 = "X new orders" summary
}

export interface LiveOrderBannerConfig {
  data: LiveOrderBannerData;
  duration?: number; // ms before auto-dismiss, default 5000
  onPress?: () => void;
  onDismiss?: () => void;
}

interface LiveOrderBannerContextValue {
  showLiveOrderBanner: (config: LiveOrderBannerConfig) => void;
}

// ════════════════════════════════════════════════════════════════════════════
// Constants
// ════════════════════════════════════════════════════════════════════════════

const DEFAULT_DURATION = 5000;
const SWIPE_DISMISS_THRESHOLD = -60;
const SWIPE_VELOCITY_THRESHOLD = -400;

const SPRING_CONFIG = {
  damping: MotionTokens.spring.damping,
  stiffness: MotionTokens.spring.stiffness,
  mass: MotionTokens.spring.mass,
};

// ════════════════════════════════════════════════════════════════════════════
// Context
// ════════════════════════════════════════════════════════════════════════════

const LiveOrderBannerContext =
  createContext<LiveOrderBannerContextValue | null>(null);

export const useLiveOrderBanner = () => {
  const ctx = useContext(LiveOrderBannerContext);
  if (!ctx) {
    throw new Error(
      "useLiveOrderBanner must be used within LiveOrderBannerProvider",
    );
  }
  return ctx;
};

// ════════════════════════════════════════════════════════════════════════════
// Banner Item — the animated card
// ════════════════════════════════════════════════════════════════════════════

const BannerItem: React.FC<{
  config: LiveOrderBannerConfig;
  onFinished: () => void;
}> = ({ config, onFinished }) => {
  const { theme } = useTheme();
  const isDark = theme.isDark;
  const colors = theme.colors;
  const insets = useSafeAreaInsets();
  const shadows = createElevationShadows(isDark);

  const { data, duration = DEFAULT_DURATION, onPress, onDismiss } = config;

  // ── Animated values ───────────────────────────────────────────────────
  const translateY = useSharedValue(-200);
  const opacity = useSharedValue(0);
  const scale = useSharedValue(0.92);
  const progressWidth = useSharedValue(1); // 1 → 0
  const gestureTranslateY = useSharedValue(0);
  const isGestureDismissing = useSharedValue(false);
  const dismissedRef = useRef(false);

  const dismiss = useCallback(() => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    onDismiss?.();
    onFinished();
  }, [onDismiss, onFinished]);

  // ── Entrance animation ────────────────────────────────────────────────
  useEffect(() => {
    // Haptic on banner appear
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    // Spring down from top
    translateY.value = withSpring(0, SPRING_CONFIG);
    opacity.value = withTiming(1, { duration: MotionTokens.duration.normal });
    scale.value = withSpring(1, SPRING_CONFIG);

    // Auto-dismiss countdown
    progressWidth.value = withTiming(0, {
      duration,
      easing: Easing.linear,
    });

    const autoTimer = setTimeout(() => {
      if (!dismissedRef.current) {
        // Animate out
        translateY.value = withSpring(-200, {
          ...SPRING_CONFIG,
          stiffness: 300,
        });
        opacity.value = withTiming(0, {
          duration: MotionTokens.duration.fast,
        });
        setTimeout(dismiss, MotionTokens.duration.fast + 60);
      }
    }, duration);

    return () => clearTimeout(autoTimer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Swipe-to-dismiss gesture ──────────────────────────────────────────
  const panGesture = Gesture.Pan()
    .onUpdate((e) => {
      // Only allow upward swipe (negative Y)
      if (e.translationY < 0) {
        gestureTranslateY.value = e.translationY;
      }
    })
    .onEnd((e) => {
      if (
        e.translationY < SWIPE_DISMISS_THRESHOLD ||
        e.velocityY < SWIPE_VELOCITY_THRESHOLD
      ) {
        // Dismiss
        isGestureDismissing.value = true;
        gestureTranslateY.value = withSpring(-300, {
          ...SPRING_CONFIG,
          stiffness: 400,
        });
        opacity.value = withTiming(0, {
          duration: MotionTokens.duration.fast,
        });
        runOnJS(dismiss)();
      } else {
        // Snap back
        gestureTranslateY.value = withSpring(0, SPRING_CONFIG);
      }
    });

  // ── Animated styles ───────────────────────────────────────────────────
  const bannerAnimatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: translateY.value + gestureTranslateY.value },
      { scale: scale.value },
    ],
    opacity: opacity.value,
  }));

  const progressAnimatedStyle = useAnimatedStyle(() => ({
    width: `${progressWidth.value * 100}%`,
  }));

  // ── Formatting ────────────────────────────────────────────────────────
  const isGrouped = (data.groupedCount ?? 0) > 1;
  const heading = isGrouped
    ? `${data.groupedCount} new orders!`
    : data.customerName;

  const subtitle = isGrouped
    ? "Tap to view all pending orders"
    : (() => {
        const parts: string[] = [];
        if (typeof data.itemsCount === "number") {
          parts.push(
            `${data.itemsCount} item${data.itemsCount === 1 ? "" : "s"}`,
          );
        }
        if (typeof data.totalAmount === "number") {
          parts.push(`₱${data.totalAmount.toFixed(2)}`);
        }
        return parts.length > 0
          ? parts.join(" · ")
          : "New pickup order received";
      })();

  const handlePress = () => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onPress?.();
    onFinished();
  };

  // ── Surface colors ────────────────────────────────────────────────────
  const surfaceBg = isDark ? "rgba(30,30,30,0.97)" : "rgba(255,255,255,0.98)";
  const accentColor = colors.primary;
  const accentBg = isDark ? "rgba(34,197,94,0.12)" : "rgba(76,175,80,0.10)";

  return (
    <GestureDetector gesture={panGesture}>
      <Animated.View
        style={[
          styles.bannerOuter,
          {
            top: insets.top + (Platform.OS === "android" ? 8 : 4),
          },
          bannerAnimatedStyle,
        ]}
      >
        <Pressable
          onPress={handlePress}
          style={({ pressed }) => [
            styles.bannerContainer,
            shadows.xl,
            {
              backgroundColor: surfaceBg,
              borderColor: isDark
                ? "rgba(255,255,255,0.08)"
                : "rgba(0,0,0,0.06)",
              transform: [{ scale: pressed ? 0.98 : 1 }],
            },
          ]}
        >
          {/* Icon area */}
          <View style={[styles.iconContainer, { backgroundColor: accentBg }]}>
            <Ionicons
              name={isGrouped ? "layers" : "bag-check"}
              size={22}
              color={accentColor}
            />
          </View>

          {/* Content */}
          <View style={styles.contentArea}>
            <View style={styles.headerRow}>
              <Text
                style={[styles.heading, { color: colors.text }]}
                numberOfLines={1}
              >
                {heading}
              </Text>
              <Text style={[styles.timeLabel, { color: colors.textTertiary }]}>
                just now
              </Text>
            </View>

            <Text
              style={[styles.subtitle, { color: colors.textSecondary }]}
              numberOfLines={1}
            >
              {subtitle}
            </Text>

            {/* Action hint */}
            <View style={styles.actionRow}>
              <Text style={[styles.actionText, { color: accentColor }]}>
                {isGrouped ? "View orders" : "View order"}
              </Text>
              <Ionicons
                name="chevron-forward"
                size={14}
                color={accentColor}
                style={{ marginLeft: 2, marginTop: 1 }}
              />
            </View>
          </View>
        </Pressable>

        {/* Countdown progress bar */}
        <View
          style={[
            styles.progressTrack,
            {
              backgroundColor: isDark
                ? "rgba(255,255,255,0.06)"
                : "rgba(0,0,0,0.04)",
            },
          ]}
        >
          <Animated.View
            style={[
              styles.progressFill,
              { backgroundColor: accentColor },
              progressAnimatedStyle,
            ]}
          />
        </View>
      </Animated.View>
    </GestureDetector>
  );
};

// ════════════════════════════════════════════════════════════════════════════
// Provider — queue manager + renderer
// ════════════════════════════════════════════════════════════════════════════

export const LiveOrderBannerProvider: React.FC<{
  children: React.ReactNode;
}> = ({ children }) => {
  const [current, setCurrent] = useState<LiveOrderBannerConfig | null>(null);
  const queueRef = useRef<LiveOrderBannerConfig[]>([]);

  const advance = useCallback(() => {
    setCurrent(null);
    // Slight delay before showing next banner in queue
    setTimeout(() => {
      if (queueRef.current.length > 0) {
        const next = queueRef.current.shift()!;
        setCurrent(next);
      }
    }, 250);
  }, []);

  const showLiveOrderBanner = useCallback(
    (config: LiveOrderBannerConfig) => {
      if (!current) {
        setCurrent(config);
      } else {
        // Queue it — max 5 in queue
        if (queueRef.current.length < 5) {
          queueRef.current.push(config);
        }
      }
    },
    [current],
  );

  return (
    <LiveOrderBannerContext.Provider value={{ showLiveOrderBanner }}>
      {children}
      {current ? (
        <BannerItem
          key={current.data.id}
          config={current}
          onFinished={advance}
        />
      ) : null}
    </LiveOrderBannerContext.Provider>
  );
};

// ════════════════════════════════════════════════════════════════════════════
// Styles
// ════════════════════════════════════════════════════════════════════════════

const styles = StyleSheet.create({
  bannerOuter: {
    position: "absolute",
    left: DesignTokens.spacing.md,
    right: DesignTokens.spacing.md,
    zIndex: 10000,
    alignItems: "center",
  },
  bannerContainer: {
    width: "100%",
    maxWidth: 420,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: DesignTokens.radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: DesignTokens.spacing.md,
    paddingHorizontal: DesignTokens.spacing.base,
    gap: DesignTokens.spacing.md,
    overflow: "hidden",
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: DesignTokens.radius.md,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  contentArea: {
    flex: 1,
    gap: 2,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: DesignTokens.spacing.sm,
  },
  heading: {
    fontSize: DesignTokens.typography.fontSize.base,
    fontWeight: "700",
    letterSpacing: DesignTokens.typography.letterSpacing.tight,
    flex: 1,
  },
  timeLabel: {
    fontSize: DesignTokens.typography.fontSize.xs,
    fontWeight: "500",
    flexShrink: 0,
  },
  subtitle: {
    fontSize: DesignTokens.typography.fontSize.sm,
    fontWeight: "500",
    lineHeight: 18,
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 3,
  },
  actionText: {
    fontSize: DesignTokens.typography.fontSize.sm,
    fontWeight: "700",
    letterSpacing: DesignTokens.typography.letterSpacing.wide,
  },
  progressTrack: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 3,
    borderBottomLeftRadius: DesignTokens.radius.xl,
    borderBottomRightRadius: DesignTokens.radius.xl,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 2,
  },
});
