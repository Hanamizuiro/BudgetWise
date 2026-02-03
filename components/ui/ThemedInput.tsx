// ThemedInput Component
// Input component with consistent styling and error handling

import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import {
    TextInput as RNTextInput,
    TextInputProps as RNTextInputProps,
    StyleProp,
    TextStyle,
    View,
} from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { ThemedText } from "./ThemedText";

interface ThemedInputProps extends RNTextInputProps {
  icon?: keyof typeof Ionicons.glyphMap;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  error?: string;
  label?: string;
  style?: StyleProp<TextStyle>;
}

export function ThemedInput({
  icon,
  leftIcon,
  rightIcon,
  error,
  label,
  style,
  ...props
}: ThemedInputProps) {
  const { theme } = useTheme();

  return (
    <View style={{ marginBottom: theme.spacing.base }}>
      {label && (
        <ThemedText
          variant="caption"
          weight="medium"
          style={{ marginBottom: theme.spacing.xs }}
        >
          {label}
        </ThemedText>
      )}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          backgroundColor: theme.colors.surface,
          borderRadius: theme.borderRadius.md,
          borderWidth: 1,
          borderColor: error ? theme.colors.error : theme.colors.border,
          paddingHorizontal: theme.spacing.base,
          ...theme.shadows.sm,
        }}
      >
        {(leftIcon || icon) && (
          <View style={{ marginRight: theme.spacing.sm }}>
            {leftIcon ||
              (icon && (
                <Ionicons
                  name={icon}
                  size={20}
                  color={theme.colors.textSecondary}
                />
              ))}
          </View>
        )}
        <RNTextInput
          style={[
            {
              flex: 1,
              paddingVertical: theme.spacing.md,
              fontSize: theme.typography.fontSize.base,
              fontFamily: theme.typography.fontFamily.regular,
              color: theme.colors.text,
            },
            style,
          ]}
          placeholderTextColor={theme.colors.textTertiary}
          {...props}
        />
        {rightIcon && (
          <View style={{ marginLeft: theme.spacing.sm }}>{rightIcon}</View>
        )}
      </View>
      {error && (
        <Animated.View entering={FadeIn} exiting={FadeOut}>
          <ThemedText
            variant="small"
            color="error"
            style={{ marginTop: theme.spacing.xs }}
          >
            {error}
          </ThemedText>
        </Animated.View>
      )}
    </View>
  );
}

export default ThemedInput;
