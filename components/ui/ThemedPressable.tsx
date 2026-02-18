/**
 * ThemedPressable Component
 *
 * A drop-in replacement for TouchableOpacity that follows React Native best practices.
 * Uses Pressable under the hood (recommended by Vercel React Native skills).
 *
 * Benefits over TouchableOpacity:
 * - Better press state customization via `style` function
 * - Supports hover/focus states (useful for web/TV)
 * - More consistent behavior across platforms
 * - Future-proof (TouchableOpacity is legacy)
 */

import {
  DEFAULT_TOUCH_HIT_SLOP,
  minTouchTargetStyle,
} from "@/utils/accessibility";
import React from "react";
import {
  GestureResponderEvent,
  Pressable,
  PressableProps,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface ThemedPressableProps extends Omit<PressableProps, "style"> {
  /** Style for the pressable container */
  style?: StyleProp<ViewStyle>;
  /** Opacity when pressed (default: 0.7) */
  activeOpacity?: number;
  /** Whether the button is disabled */
  disabled?: boolean;
  /** Children elements */
  children: React.ReactNode;
  /** Use animated feedback (smoother but slightly heavier) */
  animated?: boolean;
  /** Scale when pressed (only when animated=true) */
  pressScale?: number;
  /** Enforce minimum touch target for accessibility */
  minTouchTarget?: boolean;
}

/**
 * ThemedPressable - Modern replacement for TouchableOpacity
 *
 * @example
 * // Basic usage
 * <ThemedPressable onPress={handlePress}>
 *   <Text>Click me</Text>
 * </ThemedPressable>
 *
 * @example
 * // With animation
 * <ThemedPressable onPress={handlePress} animated pressScale={0.95}>
 *   <Text>Animated button</Text>
 * </ThemedPressable>
 */
export const ThemedPressable = React.forwardRef<View, ThemedPressableProps>(
  (
    {
      style,
      activeOpacity = 0.7,
      disabled = false,
      children,
      animated = false,
      pressScale = 0.98,
      onPressIn,
      onPressOut,
      minTouchTarget = true,
      ...props
    },
    ref,
  ) => {
    const scale = useSharedValue(1);
    const opacity = useSharedValue(1);

    const handlePressIn = (e: GestureResponderEvent) => {
      if (animated) {
        scale.value = withTiming(pressScale, { duration: 100 });
      }
      opacity.value = withTiming(activeOpacity, { duration: 100 });
      onPressIn?.(e);
    };

    const handlePressOut = (e: GestureResponderEvent) => {
      if (animated) {
        scale.value = withTiming(1, { duration: 100 });
      }
      opacity.value = withTiming(1, { duration: 100 });
      onPressOut?.(e);
    };

    const animatedStyle = useAnimatedStyle(() => ({
      transform: [{ scale: scale.value }],
      opacity: opacity.value,
    }));

    return (
      <AnimatedPressable
        ref={ref}
        style={[
          styles.base,
          minTouchTarget && minTouchTargetStyle(),
          style,
          animatedStyle,
          disabled && styles.disabled,
        ]}
        disabled={disabled}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        accessible={props.accessible ?? true}
        focusable={props.focusable ?? true}
        accessibilityRole={props.accessibilityRole ?? (props.onPress ? "button" : undefined)}
        accessibilityState={{
          ...props.accessibilityState,
          disabled: disabled || props.accessibilityState?.disabled,
        }}
        hitSlop={props.hitSlop ?? DEFAULT_TOUCH_HIT_SLOP}
        {...props}
      >
        {children}
      </AnimatedPressable>
    );
  },
);

ThemedPressable.displayName = "ThemedPressable";

/**
 * Simple non-animated version for maximum performance in lists
 */
export const SimplePressable = React.forwardRef<
  View,
  Omit<ThemedPressableProps, "animated" | "pressScale">
>(
  (
    {
      style,
      activeOpacity = 0.7,
      disabled = false,
      children,
      minTouchTarget = true,
      ...props
    },
    ref,
  ) => {
  return (
    <Pressable
      ref={ref}
      style={({ pressed }) => [
        styles.base,
        minTouchTarget && minTouchTargetStyle(),
        style as ViewStyle,
        pressed && { opacity: activeOpacity },
        disabled && styles.disabled,
      ]}
      disabled={disabled}
      accessible={props.accessible ?? true}
      focusable={props.focusable ?? true}
      accessibilityRole={props.accessibilityRole ?? (props.onPress ? "button" : undefined)}
      accessibilityState={{
        ...props.accessibilityState,
        disabled: disabled || props.accessibilityState?.disabled,
      }}
      hitSlop={props.hitSlop ?? DEFAULT_TOUCH_HIT_SLOP}
      {...props}
    >
      {children}
    </Pressable>
  );
});

SimplePressable.displayName = "SimplePressable";

const styles = StyleSheet.create({
  base: {
    // No base styles - fully controlled by consumer
  },
  disabled: {
    opacity: 0.5,
  },
});

export default ThemedPressable;
