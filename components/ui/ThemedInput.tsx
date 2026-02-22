// ThemedInput Component
// Input component with consistent styling and error handling

import { useThemeCompat as useTheme } from "@/stores/themeStore";
import {
  textInputA11yProps,
  warnIfLowContrast,
} from "@/utils/accessibility";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import {
    TextInput as RNTextInput,
    TextInputProps as RNTextInputProps,
    StyleProp,
    StyleSheet,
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
  const a11yLabel = label || props.placeholder || "Input field";

  warnIfLowContrast(
    theme.colors.text,
    theme.colors.surface,
    "ThemedInput text/surface",
    4.5,
  );

  warnIfLowContrast(
    theme.colors.textSecondary,
    theme.colors.surface,
    "ThemedInput label/surface",
    3,
  );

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
          minHeight: 44,
          ...theme.shadows.sm,
        }}
      >
        {(leftIcon || icon) && (
          <View
            style={[
              styles.iconSlot,
              {
                marginRight: theme.spacing.sm,
              },
            ]}
          >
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
              paddingVertical: theme.spacing.sm,
              fontSize: theme.typography.fontSize.base,
              fontFamily: theme.typography.fontFamily.regular,
              color: theme.colors.text,
            },
            style,
          ]}
          placeholderTextColor={theme.colors.textTertiary}
          {...props}
          {...textInputA11yProps(
            a11yLabel,
            props.accessibilityHint,
            error,
          )}
          accessibilityLabel={props.accessibilityLabel ?? a11yLabel}
          accessibilityHint={props.accessibilityHint}
          accessibilityState={{
            ...props.accessibilityState,
            disabled: props.editable === false || props.accessibilityState?.disabled,
          }}
        />
        {rightIcon && (
          <View
            style={[
              styles.iconSlot,
              {
                marginLeft: theme.spacing.sm,
              },
            ]}
          >
            {rightIcon}
          </View>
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

const styles = StyleSheet.create({
  iconSlot: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
  },
});

export default ThemedInput;
