/**
 * SwipeableRow Component
 * 
 * A swipeable list item that reveals action buttons on swipe.
 * Like iOS Mail app, Twitter, and most modern apps.
 * 
 * Uses react-native-gesture-handler and Reanimated for smooth 60fps animations.
 */

import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { haptics } from "@/utils/haptics";
import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useRef } from "react";
import {
    StyleProp,
    StyleSheet,
    Text,
        View,
    ViewStyle,
} from "react-native";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
    runOnJS,
    useAnimatedStyle,
    useSharedValue,
    withSpring,
    withTiming,
} from "react-native-reanimated";

export interface SwipeAction {
  /** Icon name from Ionicons */
  icon: keyof typeof Ionicons.glyphMap;
  /** Background color of the action button */
  backgroundColor: string;
  /** Icon color */
  iconColor?: string;
  /** Label text (optional) */
  label?: string;
  /** Callback when action is triggered */
  onPress: () => void;
  /** Whether this is a destructive action (like delete) */
  isDestructive?: boolean;
}

interface SwipeableRowProps {
  /** The content to display in the row */
  children: React.ReactNode;
  /** Actions revealed when swiping left (right side buttons) */
  leftActions?: SwipeAction[];
  /** Actions revealed when swiping right (left side buttons) */
  rightActions?: SwipeAction[];
  /** Whether swipe is enabled */
  enabled?: boolean;
  /** Width of each action button */
  actionWidth?: number;
  /** Container style */
  style?: StyleProp<ViewStyle>;
  /** Called when swipe starts */
  onSwipeStart?: () => void;
  /** Called when swipe ends */
  onSwipeEnd?: () => void;
}

const SPRING_CONFIG = {
  damping: 20,
  stiffness: 200,
  mass: 0.5,
};

const ACTION_BUTTON_WIDTH = 70;
const SWIPE_THRESHOLD = 0.4; // 40% of total action width to trigger

export default function SwipeableRow({
  children,
  leftActions = [],
  rightActions = [],
  enabled = true,
  actionWidth = ACTION_BUTTON_WIDTH,
  style,
  onSwipeStart,
  onSwipeEnd,
}: SwipeableRowProps) {
  const { theme } = useTheme();
  const translateX = useSharedValue(0);
  const startX = useSharedValue(0);
  const isSwipeActive = useRef(false);

  const leftActionsWidth = leftActions.length * actionWidth;
  const rightActionsWidth = rightActions.length * actionWidth;

  const triggerHaptic = useCallback(() => {
    haptics.light();
  }, []);

  const handleActionPress = useCallback((action: SwipeAction) => {
    // Close the swipe first
    translateX.value = withSpring(0, SPRING_CONFIG);
    
    // Then trigger the action
    if (action.isDestructive) {
      haptics.warning();
    } else {
      haptics.light();
    }
    action.onPress();
  }, [translateX]);

  const panGesture = Gesture.Pan()
    .enabled(enabled)
    .activeOffsetX([-10, 10])
    .failOffsetY([-5, 5])
    .onStart(() => {
      startX.value = translateX.value;
      isSwipeActive.current = true;
      if (onSwipeStart) {
        runOnJS(onSwipeStart)();
      }
    })
    .onUpdate((event) => {
      let newTranslateX = startX.value + event.translationX;
      
      // Limit swipe distance
      if (rightActions.length > 0) {
        newTranslateX = Math.max(newTranslateX, -rightActionsWidth);
      } else {
        newTranslateX = Math.max(newTranslateX, 0);
      }
      
      if (leftActions.length > 0) {
        newTranslateX = Math.min(newTranslateX, leftActionsWidth);
      } else {
        newTranslateX = Math.min(newTranslateX, 0);
      }
      
      translateX.value = newTranslateX;
    })
    .onEnd((event) => {
      isSwipeActive.current = false;
      
      // Determine if we should snap open or closed
      const velocity = event.velocityX;
      const leftThreshold = leftActionsWidth * SWIPE_THRESHOLD;
      const rightThreshold = rightActionsWidth * SWIPE_THRESHOLD;
      
      if (velocity > 500 && leftActions.length > 0) {
        // Fast swipe right - open left actions
        translateX.value = withSpring(leftActionsWidth, SPRING_CONFIG);
        runOnJS(triggerHaptic)();
      } else if (velocity < -500 && rightActions.length > 0) {
        // Fast swipe left - open right actions
        translateX.value = withSpring(-rightActionsWidth, SPRING_CONFIG);
        runOnJS(triggerHaptic)();
      } else if (translateX.value > leftThreshold && leftActions.length > 0) {
        // Opened past threshold - snap open
        translateX.value = withSpring(leftActionsWidth, SPRING_CONFIG);
        runOnJS(triggerHaptic)();
      } else if (translateX.value < -rightThreshold && rightActions.length > 0) {
        // Opened past threshold - snap open
        translateX.value = withSpring(-rightActionsWidth, SPRING_CONFIG);
        runOnJS(triggerHaptic)();
      } else {
        // Snap closed
        translateX.value = withSpring(0, SPRING_CONFIG);
      }
      
      if (onSwipeEnd) {
        runOnJS(onSwipeEnd)();
      }
    });

  const animatedRowStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  const leftActionsStyle = useAnimatedStyle(() => ({
    width: leftActionsWidth,
    opacity: translateX.value > 0 ? 1 : 0,
  }));

  const rightActionsStyle = useAnimatedStyle(() => ({
    width: rightActionsWidth,
    opacity: translateX.value < 0 ? 1 : 0,
  }));

  // Close swipe when tapping anywhere
  const closeSwipe = useCallback(() => {
    if (translateX.value !== 0) {
      translateX.value = withTiming(0, { duration: 200 });
    }
  }, [translateX]);

  const renderAction = (action: SwipeAction, index: number) => (
    <SimplePressable
      key={index}
      style={[
        styles.actionButton,
        { width: actionWidth, backgroundColor: action.backgroundColor },
      ]}
      onPress={() => handleActionPress(action)}
      >
      <Ionicons
        name={action.icon}
        size={24}
        color={action.iconColor || "#FFFFFF"}
      />
      {action.label && (
        <Text style={[styles.actionLabel, { color: action.iconColor || "#FFFFFF" }]}>
          {action.label}
        </Text>
      )}
    </SimplePressable>
  );

  return (
    <View style={[styles.container, style]}>
      {/* Left actions (revealed when swiping right) */}
      {leftActions.length > 0 && (
        <Animated.View style={[styles.leftActions, leftActionsStyle]}>
          {leftActions.map(renderAction)}
        </Animated.View>
      )}

      {/* Right actions (revealed when swiping left) */}
      {rightActions.length > 0 && (
        <Animated.View style={[styles.rightActions, rightActionsStyle]}>
          {rightActions.map(renderAction)}
        </Animated.View>
      )}

      {/* Main content */}
      <GestureDetector gesture={panGesture}>
        <Animated.View
          style={[
            styles.rowContent,
            { backgroundColor: theme.colors.background },
            animatedRowStyle,
          ]}
        >
          <SimplePressable onPress={closeSwipe}>
            {children}
          </SimplePressable>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

/**
 * Convenience function to create a delete action
 */
export function createDeleteAction(onPress: () => void): SwipeAction {
  return {
    icon: "trash-outline",
    backgroundColor: "#F44336",
    iconColor: "#FFFFFF",
    label: "Delete",
    onPress,
    isDestructive: true,
  };
}

/**
 * Convenience function to create an edit action
 */
export function createEditAction(onPress: () => void): SwipeAction {
  return {
    icon: "pencil-outline",
    backgroundColor: "#2196F3",
    iconColor: "#FFFFFF",
    label: "Edit",
    onPress,
    isDestructive: false,
  };
}

/**
 * Convenience function to create an archive action
 */
export function createArchiveAction(onPress: () => void): SwipeAction {
  return {
    icon: "archive-outline",
    backgroundColor: "#9C27B0",
    iconColor: "#FFFFFF",
    label: "Archive",
    onPress,
    isDestructive: false,
  };
}

const styles = StyleSheet.create({
  container: {
    overflow: "hidden",
    position: "relative",
  },
  rowContent: {
    zIndex: 1,
  },
  leftActions: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    flexDirection: "row",
    alignItems: "stretch",
    zIndex: 0,
  },
  rightActions: {
    position: "absolute",
    right: 0,
    top: 0,
    bottom: 0,
    flexDirection: "row",
    alignItems: "stretch",
    zIndex: 0,
  },
  actionButton: {
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 8,
  },
  actionLabel: {
    fontSize: 11,
    fontWeight: "500",
    marginTop: 2,
  },
});

