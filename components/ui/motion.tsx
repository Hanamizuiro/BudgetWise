import { MotionTokens } from "@/constants/designTokens";
import React from "react";
import type { StyleProp, ViewStyle } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  LinearTransition,
} from "react-native-reanimated";

const baseDuration = MotionTokens.duration;

export const MotionPresets = {
  cardEntry: (index = 0) =>
    FadeInDown.delay(index * 28)
      .duration(baseDuration.normal)
      .easing(Easing.out(Easing.cubic)),
  statusChange: LinearTransition.duration(baseDuration.fast).easing(
    Easing.out(Easing.cubic),
  ),
  tabEnter: FadeIn.duration(baseDuration.fast).easing(Easing.out(Easing.cubic)),
  tabExit: FadeOut.duration(baseDuration.fast),
};

type MotionViewProps = React.PropsWithChildren<{
  style?: StyleProp<ViewStyle>;
  delayIndex?: number;
  testID?: string;
}>;

export function AnimatedCard({
  children,
  style,
  delayIndex = 0,
  testID,
}: MotionViewProps) {
  return (
    <Animated.View
      testID={testID}
      entering={MotionPresets.cardEntry(delayIndex)}
      layout={MotionPresets.statusChange}
      style={style}
    >
      {children}
    </Animated.View>
  );
}

export function AnimatedTabTransition({ children, style, testID }: MotionViewProps) {
  return (
    <Animated.View
      testID={testID}
      entering={MotionPresets.tabEnter}
      exiting={MotionPresets.tabExit}
      style={style}
    >
      {children}
    </Animated.View>
  );
}
