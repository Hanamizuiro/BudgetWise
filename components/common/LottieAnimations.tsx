/**
 * Lottie Animations Component
 * Beautiful animated illustrations using Lottie for enhanced UX
 *
 * Features:
 * - Loading states with animated illustrations
 * - Success/completion celebrations
 * - Navigation arrival animation
 * - Empty states with engaging animations
 *
 * Usage:
 * ```tsx
 * import { LottieLoader, LottieSuccess, LottieEmpty } from '@/components/common/LottieAnimations';
 *
 * // Loading state
 * <LottieLoader message="Finding restaurants..." />
 *
 * // Success celebration
 * <LottieSuccess message="Order placed!" onComplete={() => {}} />
 *
 * // Empty state
 * <LottieEmpty
 *   title="No favorites yet"
 *   message="Start exploring to add your favorite spots!"
 * />
 * ```
 */

import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { TIMING } from "@/constants/config";
import LottieView from "lottie-react-native";
import React, { useEffect, useRef } from "react";
import { Dimensions, StyleSheet, Text, View } from "react-native";
import Animated, {
    FadeIn,
    FadeOut,
    useAnimatedStyle,
    useSharedValue,
    withRepeat,
    withSequence,
    withTiming,
} from "react-native-reanimated";

const { width } = Dimensions.get("window");

// ============================================================================
// Animation Data (Inline JSON - No external files needed)
// ============================================================================

/**
 * Simple loading dots animation data
 * Three bouncing dots pattern
 */
const LOADING_ANIMATION = {
  v: "5.7.4",
  fr: 30,
  ip: 0,
  op: 60,
  w: 200,
  h: 100,
  nm: "Loading",
  ddd: 0,
  assets: [],
  layers: [
    {
      ddd: 0,
      ind: 1,
      ty: 4,
      nm: "Dot 1",
      sr: 1,
      ks: {
        o: { a: 0, k: 100 },
        p: {
          a: 1,
          k: [
            { t: 0, s: [60, 60, 0], e: [60, 40, 0] },
            { t: 15, s: [60, 40, 0], e: [60, 60, 0] },
            { t: 30, s: [60, 60, 0] },
          ],
        },
        s: { a: 0, k: [100, 100, 100] },
      },
      shapes: [
        {
          ty: "el",
          p: { a: 0, k: [0, 0] },
          s: { a: 0, k: [20, 20] },
        },
        {
          ty: "fl",
          c: { a: 0, k: [0.267, 0.694, 0.498, 1] },
        },
      ],
    },
    {
      ddd: 0,
      ind: 2,
      ty: 4,
      nm: "Dot 2",
      sr: 1,
      ks: {
        o: { a: 0, k: 100 },
        p: {
          a: 1,
          k: [
            { t: 10, s: [100, 60, 0], e: [100, 40, 0] },
            { t: 25, s: [100, 40, 0], e: [100, 60, 0] },
            { t: 40, s: [100, 60, 0] },
          ],
        },
        s: { a: 0, k: [100, 100, 100] },
      },
      shapes: [
        {
          ty: "el",
          p: { a: 0, k: [0, 0] },
          s: { a: 0, k: [20, 20] },
        },
        {
          ty: "fl",
          c: { a: 0, k: [0.267, 0.694, 0.498, 1] },
        },
      ],
    },
    {
      ddd: 0,
      ind: 3,
      ty: 4,
      nm: "Dot 3",
      sr: 1,
      ks: {
        o: { a: 0, k: 100 },
        p: {
          a: 1,
          k: [
            { t: 20, s: [140, 60, 0], e: [140, 40, 0] },
            { t: 35, s: [140, 40, 0], e: [140, 60, 0] },
            { t: 50, s: [140, 60, 0] },
          ],
        },
        s: { a: 0, k: [100, 100, 100] },
      },
      shapes: [
        {
          ty: "el",
          p: { a: 0, k: [0, 0] },
          s: { a: 0, k: [20, 20] },
        },
        {
          ty: "fl",
          c: { a: 0, k: [0.267, 0.694, 0.498, 1] },
        },
      ],
    },
  ],
};

/**
 * Success checkmark animation data
 */
const SUCCESS_ANIMATION = {
  v: "5.7.4",
  fr: 60,
  ip: 0,
  op: 60,
  w: 200,
  h: 200,
  nm: "Success",
  ddd: 0,
  assets: [],
  layers: [
    {
      ddd: 0,
      ind: 1,
      ty: 4,
      nm: "Circle",
      sr: 1,
      ks: {
        o: { a: 0, k: 100 },
        p: { a: 0, k: [100, 100, 0] },
        s: {
          a: 1,
          k: [
            { t: 0, s: [0, 0, 100], e: [100, 100, 100] },
            { t: 20, s: [100, 100, 100], e: [110, 110, 100] },
            { t: 25, s: [110, 110, 100], e: [100, 100, 100] },
            { t: 30, s: [100, 100, 100] },
          ],
        },
      },
      shapes: [
        {
          ty: "el",
          p: { a: 0, k: [0, 0] },
          s: { a: 0, k: [140, 140] },
        },
        {
          ty: "fl",
          c: { a: 0, k: [0.063, 0.725, 0.506, 1] },
        },
      ],
    },
    {
      ddd: 0,
      ind: 2,
      ty: 4,
      nm: "Check",
      sr: 1,
      ks: {
        o: {
          a: 1,
          k: [
            { t: 20, s: [0], e: [100] },
            { t: 30, s: [100] },
          ],
        },
        p: { a: 0, k: [100, 100, 0] },
        s: { a: 0, k: [100, 100, 100] },
      },
      shapes: [
        {
          ty: "sh",
          ks: {
            a: 0,
            k: {
              c: false,
              v: [
                [-30, 0],
                [-10, 20],
                [30, -25],
              ],
              i: [
                [0, 0],
                [0, 0],
                [0, 0],
              ],
              o: [
                [0, 0],
                [0, 0],
                [0, 0],
              ],
            },
          },
        },
        {
          ty: "st",
          c: { a: 0, k: [1, 1, 1, 1] },
          w: { a: 0, k: 10 },
          lc: 2,
          lj: 2,
        },
        {
          ty: "tm",
          s: { a: 0, k: 0 },
          e: {
            a: 1,
            k: [
              { t: 25, s: [0], e: [100] },
              { t: 45, s: [100] },
            ],
          },
        },
      ],
    },
  ],
};

// ============================================================================
// Component Props
// ============================================================================

interface LottieLoaderProps {
  /** Message to display below the animation */
  message?: string;
  /** Size of the animation (default: 120) */
  size?: number;
  /** Custom style for the container */
  style?: object;
}

interface LottieSuccessProps {
  /** Message to display below the animation */
  message?: string;
  /** Size of the animation (default: 150) */
  size?: number;
  /** Callback when animation completes */
  onComplete?: () => void;
  /** Custom style for the container */
  style?: object;
}

interface LottieEmptyProps {
  /** Title text for the empty state */
  title: string;
  /** Description message */
  message?: string;
  /** Size of the animation (default: 200) */
  size?: number;
  /** Custom style for the container */
  style?: object;
}

interface LottieArrivalProps {
  /** Destination name */
  destination?: string;
  /** Size of the animation (default: 180) */
  size?: number;
  /** Callback when animation completes */
  onComplete?: () => void;
  /** Custom style for the container */
  style?: object;
}

// ============================================================================
// Animated Loading Dots (Fallback without Lottie JSON)
// ============================================================================

const AnimatedDots: React.FC<{ color: string }> = ({ color }) => {
  const dot1 = useSharedValue(0);
  const dot2 = useSharedValue(0);
  const dot3 = useSharedValue(0);

  useEffect(() => {
    dot1.value = withRepeat(
      withSequence(
        withTiming(-10, { duration: 200 }),
        withTiming(0, { duration: 200 })
      ),
      -1,
      false
    );

    setTimeout(() => {
      dot2.value = withRepeat(
        withSequence(
          withTiming(-10, { duration: 200 }),
          withTiming(0, { duration: 200 })
        ),
        -1,
        false
      );
    }, 100);

    setTimeout(() => {
      dot3.value = withRepeat(
        withSequence(
          withTiming(-10, { duration: 200 }),
          withTiming(0, { duration: 200 })
        ),
        -1,
        false
      );
    }, 200);
  }, [dot1, dot2, dot3]);

  const style1 = useAnimatedStyle(() => ({
    transform: [{ translateY: dot1.value }],
  }));
  const style2 = useAnimatedStyle(() => ({
    transform: [{ translateY: dot2.value }],
  }));
  const style3 = useAnimatedStyle(() => ({
    transform: [{ translateY: dot3.value }],
  }));

  return (
    <View style={styles.dotsContainer}>
      <Animated.View style={[styles.dot, { backgroundColor: color }, style1]} />
      <Animated.View style={[styles.dot, { backgroundColor: color }, style2]} />
      <Animated.View style={[styles.dot, { backgroundColor: color }, style3]} />
    </View>
  );
};

// ============================================================================
// Lottie Loading Component
// ============================================================================

export const LottieLoader: React.FC<LottieLoaderProps> = ({
  message = "Loading...",
  size = 120,
  style,
}) => {
  const { theme } = useTheme();
  const lottieRef = useRef<LottieView>(null);

  useEffect(() => {
    lottieRef.current?.play();
  }, []);

  return (
    <Animated.View
      entering={FadeIn.duration(200)}
      style={[styles.container, style]}
    >
      <LottieView
        ref={lottieRef}
        source={LOADING_ANIMATION}
        style={{ width: size, height: size / 2 }}
        autoPlay
        loop
        colorFilters={[
          { keypath: "Dot 1", color: theme.colors.primary },
          { keypath: "Dot 2", color: theme.colors.primary },
          { keypath: "Dot 3", color: theme.colors.primary },
        ]}
      />
      <Text style={[styles.message, { color: theme.colors.textSecondary }]}>
        {message}
      </Text>
    </Animated.View>
  );
};

// ============================================================================
// Lottie Success Component
// ============================================================================

export const LottieSuccess: React.FC<LottieSuccessProps> = ({
  message = "Success!",
  size = 150,
  onComplete,
  style,
}) => {
  const { theme } = useTheme();
  const lottieRef = useRef<LottieView>(null);

  useEffect(() => {
    lottieRef.current?.play();
  }, []);

  return (
    <Animated.View
      entering={FadeIn.duration(200)}
      style={[styles.container, style]}
    >
      <LottieView
        ref={lottieRef}
        source={SUCCESS_ANIMATION}
        style={{ width: size, height: size }}
        autoPlay
        loop={false}
        onAnimationFinish={() => {
          setTimeout(() => onComplete?.(), TIMING.ANIMATION_LONG);
        }}
        colorFilters={[
          { keypath: "Circle", color: theme.colors.success || "#10B981" },
        ]}
      />
      <Text style={[styles.successMessage, { color: theme.colors.text }]}>
        {message}
      </Text>
    </Animated.View>
  );
};

// ============================================================================
// Lottie Empty State Component
// ============================================================================

export const LottieEmpty: React.FC<LottieEmptyProps> = ({
  title,
  message,
  size = 200,
  style,
}) => {
  const { theme } = useTheme();

  return (
    <Animated.View
      entering={FadeIn.duration(300)}
      style={[styles.emptyContainer, style]}
    >
      {/* Simple animated illustration for empty state */}
      <View style={[styles.emptyIcon, { borderColor: theme.colors.border }]}>
        <AnimatedDots color={theme.colors.primary} />
      </View>

      <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>
        {title}
      </Text>
      {message && (
        <Text
          style={[styles.emptyMessage, { color: theme.colors.textSecondary }]}
        >
          {message}
        </Text>
      )}
    </Animated.View>
  );
};

// ============================================================================
// Lottie Arrival Celebration Component
// ============================================================================

export const LottieArrival: React.FC<LottieArrivalProps> = ({
  destination = "your destination",
  size = 180,
  onComplete,
  style,
}) => {
  const { theme } = useTheme();
  const lottieRef = useRef<LottieView>(null);
  const scale = useSharedValue(0.8);

  useEffect(() => {
    scale.value = withSequence(
      withTiming(1.1, { duration: 300 }),
      withTiming(1, { duration: 200 })
    );

    const timer = setTimeout(() => {
      onComplete?.();
    }, 3000);

    return () => clearTimeout(timer);
  }, [scale, onComplete]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View
      entering={FadeIn.duration(200)}
      exiting={FadeOut.duration(300)}
      style={[styles.arrivalContainer, style]}
    >
      <Animated.View style={animatedStyle}>
        <LottieView
          ref={lottieRef}
          source={SUCCESS_ANIMATION}
          style={{ width: size, height: size }}
          autoPlay
          loop={false}
          colorFilters={[
            { keypath: "Circle", color: theme.colors.success || "#10B981" },
          ]}
        />
      </Animated.View>

      <Text style={[styles.arrivalTitle, { color: theme.colors.text }]}>
        You&apos;ve arrived!
      </Text>
      <Text
        style={[styles.arrivalSubtitle, { color: theme.colors.textSecondary }]}
      >
        Welcome to {destination}
      </Text>
    </Animated.View>
  );
};

// ============================================================================
// Lottie Inline Loading (for buttons, small areas)
// ============================================================================

interface LottieInlineLoaderProps {
  /** Size of the loader (default: 24) */
  size?: number;
  /** Color of the loader */
  color?: string;
}

export const LottieInlineLoader: React.FC<LottieInlineLoaderProps> = ({
  size = 24,
  color,
}) => {
  const { theme } = useTheme();
  const loaderColor = color || theme.colors.primary;

  return (
    <View style={{ width: size * 3, height: size, justifyContent: "center" }}>
      <AnimatedDots color={loaderColor} />
    </View>
  );
};

// ============================================================================
// Styles
// ============================================================================

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  message: {
    fontSize: 16,
    marginTop: 16,
    textAlign: "center",
  },
  successMessage: {
    fontSize: 20,
    fontWeight: "700",
    marginTop: 16,
    textAlign: "center",
  },
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    padding: 40,
    flex: 1,
  },
  emptyIcon: {
    width: 120,
    height: 80,
    borderRadius: 16,
    borderWidth: 2,
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: "700",
    textAlign: "center",
    marginBottom: 8,
  },
  emptyMessage: {
    fontSize: 15,
    textAlign: "center",
    lineHeight: 22,
    maxWidth: width * 0.8,
  },
  arrivalContainer: {
    alignItems: "center",
    justifyContent: "center",
    padding: 30,
    backgroundColor: "rgba(0,0,0,0.85)",
    borderRadius: 20,
    margin: 20,
  },
  arrivalTitle: {
    fontSize: 28,
    fontWeight: "800",
    marginTop: 10,
    color: "#FFFFFF",
  },
  arrivalSubtitle: {
    fontSize: 16,
    marginTop: 8,
    color: "rgba(255,255,255,0.8)",
  },
  dotsContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
});

export default {
  LottieLoader,
  LottieSuccess,
  LottieEmpty,
  LottieArrival,
  LottieInlineLoader,
};
