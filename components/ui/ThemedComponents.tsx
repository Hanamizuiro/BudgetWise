// Themed UI Components for Budget Wise
// Reusable components with consistent styling and dark mode support

import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import {
  ActivityIndicator,
  Text as RNText,
  TextInput as RNTextInput,
  TextInputProps as RNTextInputProps,
  StyleProp,
  TextStyle,
  TouchableOpacity,
  TouchableOpacityProps,
  View,
  ViewStyle,
} from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";

// ============================================================================
// Typography Components
// ============================================================================

interface ThemedTextProps {
  children: React.ReactNode;
  style?: StyleProp<TextStyle>;
  variant?:
    | "h1"
    | "h2"
    | "h3"
    | "h4"
    | "body"
    | "caption"
    | "small"
    | "title"
    | "subtitle";
  color?:
    | "primary"
    | "secondary"
    | "tertiary"
    | "inverse"
    | "error"
    | "success";
  weight?: "regular" | "medium" | "semiBold" | "bold";
  align?: "left" | "center" | "right";
  numberOfLines?: number;
}

export function ThemedText({
  children,
  style,
  variant = "body",
  color = "primary",
  weight = "regular",
  align = "left",
  numberOfLines,
}: ThemedTextProps) {
  const { theme } = useTheme();

  const variantStyles: Record<string, TextStyle> = {
    h1: {
      fontSize: theme.typography.fontSize["4xl"],
      lineHeight: theme.typography.fontSize["4xl"] * 1.2,
      fontFamily: theme.typography.fontFamily.headingBold,
    },
    h2: {
      fontSize: theme.typography.fontSize["3xl"],
      lineHeight: theme.typography.fontSize["3xl"] * 1.2,
      fontFamily: theme.typography.fontFamily.heading,
    },
    h3: {
      fontSize: theme.typography.fontSize["2xl"],
      lineHeight: theme.typography.fontSize["2xl"] * 1.3,
      fontFamily: theme.typography.fontFamily.heading,
    },
    h4: {
      fontSize: theme.typography.fontSize.xl,
      lineHeight: theme.typography.fontSize.xl * 1.4,
      fontFamily: theme.typography.fontFamily.semiBold,
    },
    title: {
      fontSize: theme.typography.fontSize["3xl"],
      lineHeight: theme.typography.fontSize["3xl"] * 1.2,
      fontFamily: theme.typography.fontFamily.bold,
    },
    subtitle: {
      fontSize: theme.typography.fontSize.lg,
      lineHeight: theme.typography.fontSize.lg * 1.4,
      fontFamily: theme.typography.fontFamily.semiBold,
    },
    body: {
      fontSize: theme.typography.fontSize.base,
      lineHeight: theme.typography.fontSize.base * 1.5,
    },
    caption: {
      fontSize: theme.typography.fontSize.sm,
      lineHeight: theme.typography.fontSize.sm * 1.5,
    },
    small: {
      fontSize: theme.typography.fontSize.xs,
      lineHeight: theme.typography.fontSize.xs * 1.5,
    },
  };

  const colorMap = {
    primary: theme.colors.text,
    secondary: theme.colors.textSecondary,
    tertiary: theme.colors.textTertiary,
    inverse: theme.colors.textInverse,
    error: theme.colors.error,
    success: theme.colors.success,
  };

  const fontFamilyMap = {
    regular: theme.typography.fontFamily.regular,
    medium: theme.typography.fontFamily.medium,
    semiBold: theme.typography.fontFamily.semiBold,
    bold: theme.typography.fontFamily.bold,
  };

  return (
    <RNText
      style={[
        variantStyles[variant],
        {
          color: colorMap[color],
          fontFamily: fontFamilyMap[weight],
          textAlign: align,
        },
        style,
      ]}
      numberOfLines={numberOfLines}
    >
      {children}
    </RNText>
  );
}

// ============================================================================
// Input Components
// ============================================================================

interface ThemedInputProps extends RNTextInputProps {
  icon?: keyof typeof Ionicons.glyphMap;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  error?: string;
  label?: string;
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

// ============================================================================
// Button Components
// ============================================================================

interface ThemedButtonProps extends TouchableOpacityProps {
  children: React.ReactNode;
  variant?: "primary" | "secondary" | "outline" | "ghost";
  size?: "small" | "medium" | "large";
  loading?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  iconPosition?: "left" | "right";
  fullWidth?: boolean;
}

export function ThemedButton({
  children,
  variant = "primary",
  size = "medium",
  loading = false,
  icon,
  leftIcon,
  rightIcon,
  iconPosition = "left",
  fullWidth = false,
  style,
  disabled,
  ...props
}: ThemedButtonProps) {
  const { theme } = useTheme();

  const sizeStyles: Record<string, ViewStyle> = {
    small: {
      paddingVertical: theme.spacing.sm,
      paddingHorizontal: theme.spacing.base,
    },
    medium: {
      paddingVertical: theme.spacing.md,
      paddingHorizontal: theme.spacing.lg,
    },
    large: {
      paddingVertical: theme.spacing.base,
      paddingHorizontal: theme.spacing.xl,
    },
  };

  const variantStyles: Record<string, ViewStyle> = {
    primary: {
      backgroundColor: theme.colors.primary,
      ...theme.shadows.md,
    },
    secondary: {
      backgroundColor: theme.colors.backgroundSecondary,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    outline: {
      backgroundColor: theme.colors.transparent,
      borderWidth: 2,
      borderColor: theme.colors.primary,
    },
    ghost: {
      backgroundColor: theme.colors.transparent,
    },
  };

  const textColor =
    variant === "primary"
      ? theme.colors.textInverse
      : variant === "outline" || variant === "ghost"
        ? theme.colors.primary
        : theme.colors.text;

  const renderLeftIcon = () => {
    if (leftIcon) return leftIcon;
    if (icon && iconPosition === "left") {
      return (
        <Ionicons
          name={icon}
          size={20}
          color={textColor}
          style={{ marginRight: theme.spacing.sm }}
        />
      );
    }
    return null;
  };

  const renderRightIcon = () => {
    if (rightIcon) return rightIcon;
    if (icon && iconPosition === "right") {
      return (
        <Ionicons
          name={icon}
          size={20}
          color={textColor}
          style={{ marginLeft: theme.spacing.sm }}
        />
      );
    }
    return null;
  };

  return (
    <TouchableOpacity
      style={[
        {
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: theme.borderRadius.md,
          opacity: disabled || loading ? 0.5 : 1,
        },
        sizeStyles[size],
        variantStyles[variant],
        fullWidth && { width: "100%" },
        style,
      ]}
      disabled={disabled || loading}
      activeOpacity={0.7}
      {...props}
    >
      {loading ? (
        <ActivityIndicator color={textColor} />
      ) : (
        <>
          {renderLeftIcon()}
          <ThemedText
            variant="body"
            weight="semiBold"
            style={{ color: textColor }}
          >
            {children}
          </ThemedText>
          {renderRightIcon()}
        </>
      )}
    </TouchableOpacity>
  );
}

// ============================================================================
// Card Component
// ============================================================================

interface ThemedCardProps {
  children: React.ReactNode;
  style?: ViewStyle;
  onPress?: () => void;
  variant?: "default" | "outlined" | "elevated";
}

export function ThemedCard({
  children,
  style,
  onPress,
  variant = "default",
}: ThemedCardProps) {
  const { theme } = useTheme();

  const variantStyles: Record<string, ViewStyle> = {
    default: {
      backgroundColor: theme.colors.surface,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    outlined: {
      backgroundColor: "transparent",
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    elevated: {
      backgroundColor: theme.colors.surface,
      borderWidth: 0,
      ...theme.shadows.lg,
    },
  };

  const CardContent = (
    <View
      style={[
        {
          borderRadius: theme.borderRadius.lg,
          padding: theme.spacing.base,
          ...theme.shadows.md,
        },
        variantStyles[variant],
        style,
      ]}
    >
      {children}
    </View>
  );

  if (onPress) {
    return (
      <TouchableOpacity onPress={onPress} activeOpacity={0.7}>
        {CardContent}
      </TouchableOpacity>
    );
  }

  return CardContent;
}

// ============================================================================
// Divider Component
// ============================================================================

interface ThemedDividerProps {
  style?: ViewStyle;
  spacing?: number;
  text?: string;
}

export function ThemedDivider({ style, spacing, text }: ThemedDividerProps) {
  const { theme } = useTheme();

  if (text) {
    return (
      <View
        style={[
          {
            flexDirection: "row",
            alignItems: "center",
            marginVertical: spacing ?? theme.spacing.lg,
          },
          style,
        ]}
      >
        <View
          style={{
            flex: 1,
            height: 1,
            backgroundColor: theme.colors.divider,
          }}
        />
        <ThemedText
          variant="caption"
          color="secondary"
          style={{ marginHorizontal: theme.spacing.base }}
        >
          {text}
        </ThemedText>
        <View
          style={{
            flex: 1,
            height: 1,
            backgroundColor: theme.colors.divider,
          }}
        />
      </View>
    );
  }

  return (
    <View
      style={[
        {
          height: 1,
          backgroundColor: theme.colors.divider,
          marginVertical: spacing ?? theme.spacing.base,
        },
        style,
      ]}
    />
  );
}

// ============================================================================
// Badge Component
// ============================================================================

interface ThemedBadgeProps {
  children: React.ReactNode;
  variant?: "success" | "error" | "warning" | "info" | "neutral";
  style?: ViewStyle;
}

export function ThemedBadge({
  children,
  variant = "neutral",
  style,
}: ThemedBadgeProps) {
  const { theme } = useTheme();

  const variantColors = {
    success: { bg: theme.colors.successBackground, text: theme.colors.success },
    error: { bg: theme.colors.errorBackground, text: theme.colors.error },
    warning: { bg: theme.colors.warningBackground, text: theme.colors.warning },
    info: { bg: theme.colors.infoBackground, text: theme.colors.info },
    neutral: {
      bg: theme.colors.backgroundSecondary,
      text: theme.colors.textSecondary,
    },
  };

  const colors = variantColors[variant];

  return (
    <View
      style={[
        {
          paddingHorizontal: theme.spacing.sm,
          paddingVertical: theme.spacing.xs,
          borderRadius: theme.borderRadius.sm,
          backgroundColor: colors.bg,
        },
        style,
      ]}
    >
      <ThemedText
        variant="small"
        weight="semiBold"
        style={{ color: colors.text }}
      >
        {children}
      </ThemedText>
    </View>
  );
}

// ============================================================================
// Switch Component (shadcn-style toggle)
// ============================================================================

interface ThemedSwitchProps {
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
  size?: "small" | "medium" | "large";
  label?: string;
  description?: string;
}

export function ThemedSwitch({
  value,
  onValueChange,
  disabled = false,
  size = "medium",
  label,
  description,
}: ThemedSwitchProps) {
  const { theme } = useTheme();
  const translateX = useSharedValue(value ? 1 : 0);

  React.useEffect(() => {
    translateX.value = withSpring(value ? 1 : 0, {
      damping: 15,
      stiffness: 120,
    });
  }, [value]);

  const sizeConfig = {
    small: { track: { width: 36, height: 20 }, thumb: 16, translate: 16 },
    medium: { track: { width: 44, height: 24 }, thumb: 20, translate: 20 },
    large: { track: { width: 52, height: 28 }, thumb: 24, translate: 24 },
  };

  const config = sizeConfig[size];

  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      translateX.value,
      [0, 1],
      [theme.colors.border, theme.colors.primary],
    ),
  }));

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateX: interpolate(
          translateX.value,
          [0, 1],
          [2, config.translate],
        ),
      },
    ],
  }));

  const handlePress = () => {
    if (!disabled) {
      onValueChange(!value);
    }
  };

  return (
    <TouchableOpacity
      onPress={handlePress}
      disabled={disabled}
      activeOpacity={0.8}
      style={{
        flexDirection: "row",
        alignItems: "center",
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <Animated.View
        style={[
          {
            width: config.track.width,
            height: config.track.height,
            borderRadius: config.track.height / 2,
            justifyContent: "center",
          },
          trackStyle,
        ]}
      >
        <Animated.View
          style={[
            {
              width: config.thumb,
              height: config.thumb,
              borderRadius: config.thumb / 2,
              backgroundColor: theme.colors.surface,
              ...theme.shadows.sm,
            },
            thumbStyle,
          ]}
        />
      </Animated.View>
      {(label || description) && (
        <View style={{ marginLeft: theme.spacing.md, flex: 1 }}>
          {label && (
            <ThemedText variant="body" weight="medium">
              {label}
            </ThemedText>
          )}
          {description && (
            <ThemedText variant="caption" color="secondary">
              {description}
            </ThemedText>
          )}
        </View>
      )}
    </TouchableOpacity>
  );
}

// ============================================================================
// Checkbox Component
// ============================================================================

interface ThemedCheckboxProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  label?: string;
  description?: string;
  size?: "small" | "medium" | "large";
}

export function ThemedCheckbox({
  checked,
  onCheckedChange,
  disabled = false,
  label,
  description,
  size = "medium",
}: ThemedCheckboxProps) {
  const { theme } = useTheme();
  const scale = useSharedValue(checked ? 1 : 0);

  React.useEffect(() => {
    scale.value = withSpring(checked ? 1 : 0, {
      damping: 12,
      stiffness: 180,
    });
  }, [checked]);

  const sizeConfig = {
    small: { box: 18, icon: 12 },
    medium: { box: 22, icon: 14 },
    large: { box: 26, icon: 18 },
  };

  const config = sizeConfig[size];

  const checkStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: scale.value,
  }));

  const handlePress = () => {
    if (!disabled) {
      onCheckedChange(!checked);
    }
  };

  return (
    <TouchableOpacity
      onPress={handlePress}
      disabled={disabled}
      activeOpacity={0.7}
      style={{
        flexDirection: "row",
        alignItems: "flex-start",
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <View
        style={{
          width: config.box,
          height: config.box,
          borderRadius: theme.borderRadius.xs,
          borderWidth: 2,
          borderColor: checked ? theme.colors.primary : theme.colors.border,
          backgroundColor: checked ? theme.colors.primary : "transparent",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Animated.View style={checkStyle}>
          <Ionicons
            name="checkmark"
            size={config.icon}
            color={theme.colors.textInverse}
          />
        </Animated.View>
      </View>
      {(label || description) && (
        <View style={{ marginLeft: theme.spacing.sm, flex: 1 }}>
          {label && (
            <ThemedText variant="body" weight="medium">
              {label}
            </ThemedText>
          )}
          {description && (
            <ThemedText
              variant="caption"
              color="secondary"
              style={{ marginTop: 2 }}
            >
              {description}
            </ThemedText>
          )}
        </View>
      )}
    </TouchableOpacity>
  );
}

// ============================================================================
// Radio Button Component
// ============================================================================

interface ThemedRadioProps {
  selected: boolean;
  onSelect: () => void;
  disabled?: boolean;
  label?: string;
  description?: string;
  size?: "small" | "medium" | "large";
}

export function ThemedRadio({
  selected,
  onSelect,
  disabled = false,
  label,
  description,
  size = "medium",
}: ThemedRadioProps) {
  const { theme } = useTheme();
  const scale = useSharedValue(selected ? 1 : 0);

  React.useEffect(() => {
    scale.value = withSpring(selected ? 1 : 0, {
      damping: 12,
      stiffness: 180,
    });
  }, [selected]);

  const sizeConfig = {
    small: { outer: 18, inner: 8 },
    medium: { outer: 22, inner: 10 },
    large: { outer: 26, inner: 12 },
  };

  const config = sizeConfig[size];

  const innerStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: scale.value,
  }));

  return (
    <TouchableOpacity
      onPress={onSelect}
      disabled={disabled}
      activeOpacity={0.7}
      style={{
        flexDirection: "row",
        alignItems: "flex-start",
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <View
        style={{
          width: config.outer,
          height: config.outer,
          borderRadius: config.outer / 2,
          borderWidth: 2,
          borderColor: selected ? theme.colors.primary : theme.colors.border,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Animated.View
          style={[
            {
              width: config.inner,
              height: config.inner,
              borderRadius: config.inner / 2,
              backgroundColor: theme.colors.primary,
            },
            innerStyle,
          ]}
        />
      </View>
      {(label || description) && (
        <View style={{ marginLeft: theme.spacing.sm, flex: 1 }}>
          {label && (
            <ThemedText variant="body" weight="medium">
              {label}
            </ThemedText>
          )}
          {description && (
            <ThemedText
              variant="caption"
              color="secondary"
              style={{ marginTop: 2 }}
            >
              {description}
            </ThemedText>
          )}
        </View>
      )}
    </TouchableOpacity>
  );
}

// ============================================================================
// Radio Group Component
// ============================================================================

interface RadioOption {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
}

interface ThemedRadioGroupProps {
  options: RadioOption[];
  value: string;
  onValueChange: (value: string) => void;
  disabled?: boolean;
  direction?: "horizontal" | "vertical";
  size?: "small" | "medium" | "large";
}

export function ThemedRadioGroup({
  options,
  value,
  onValueChange,
  disabled = false,
  direction = "vertical",
  size = "medium",
}: ThemedRadioGroupProps) {
  const { theme } = useTheme();

  return (
    <View
      style={{
        flexDirection: direction === "horizontal" ? "row" : "column",
        gap: direction === "horizontal" ? theme.spacing.lg : theme.spacing.md,
        flexWrap: direction === "horizontal" ? "wrap" : undefined,
      }}
    >
      {options.map((option) => (
        <ThemedRadio
          key={option.value}
          selected={value === option.value}
          onSelect={() => onValueChange(option.value)}
          disabled={disabled || option.disabled}
          label={option.label}
          description={option.description}
          size={size}
        />
      ))}
    </View>
  );
}

// ============================================================================
// Avatar Component
// ============================================================================

interface ThemedAvatarProps {
  source?: { uri: string } | null;
  name?: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl" | "2xl";
  status?: "online" | "offline" | "away" | "busy";
  style?: ViewStyle;
  onPress?: () => void;
}

export function ThemedAvatar({
  source,
  name,
  size = "md",
  status,
  style,
  onPress,
}: ThemedAvatarProps) {
  const { theme } = useTheme();
  const [imageError, setImageError] = React.useState(false);

  const sizeConfig = {
    xs: { container: 24, fontSize: 10, statusSize: 8 },
    sm: { container: 32, fontSize: 12, statusSize: 10 },
    md: { container: 40, fontSize: 14, statusSize: 12 },
    lg: { container: 48, fontSize: 16, statusSize: 14 },
    xl: { container: 64, fontSize: 20, statusSize: 16 },
    "2xl": { container: 80, fontSize: 24, statusSize: 18 },
  };

  const config = sizeConfig[size];

  const statusColors = {
    online: theme.colors.success,
    offline: theme.colors.textTertiary,
    away: theme.colors.warning,
    busy: theme.colors.error,
  };

  const getInitials = (name?: string) => {
    if (!name) return "?";
    const parts = name.trim().split(" ");
    if (parts.length >= 2) {
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  const showFallback = !source || imageError;

  const Container = onPress ? TouchableOpacity : View;
  const containerProps = onPress ? { onPress, activeOpacity: 0.7 } : {};

  return (
    <Container
      {...containerProps}
      style={[
        {
          width: config.container,
          height: config.container,
          borderRadius: config.container / 2,
          backgroundColor: showFallback
            ? theme.colors.primary
            : theme.colors.surface,
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
        },
        style,
      ]}
    >
      {showFallback ? (
        <ThemedText
          variant="body"
          weight="semiBold"
          style={{
            color: theme.colors.textInverse,
            fontSize: config.fontSize,
          }}
        >
          {getInitials(name)}
        </ThemedText>
      ) : (
        <Animated.Image
          entering={FadeIn.duration(200)}
          source={source}
          style={{
            width: config.container,
            height: config.container,
            borderRadius: config.container / 2,
          }}
          onError={() => setImageError(true)}
        />
      )}
      {status && (
        <View
          style={{
            position: "absolute",
            bottom: 0,
            right: 0,
            width: config.statusSize,
            height: config.statusSize,
            borderRadius: config.statusSize / 2,
            backgroundColor: statusColors[status],
            borderWidth: 2,
            borderColor: theme.colors.surface,
          }}
        />
      )}
    </Container>
  );
}

// ============================================================================
// Progress Bar Component
// ============================================================================

interface ThemedProgressProps {
  value: number; // 0-100
  size?: "small" | "medium" | "large";
  variant?: "default" | "success" | "warning" | "error";
  showLabel?: boolean;
  animated?: boolean;
  style?: ViewStyle;
}

export function ThemedProgress({
  value,
  size = "medium",
  variant = "default",
  showLabel = false,
  animated = true,
  style,
}: ThemedProgressProps) {
  const { theme } = useTheme();
  const progress = useSharedValue(0);

  React.useEffect(() => {
    const clampedValue = Math.min(100, Math.max(0, value));
    if (animated) {
      progress.value = withSpring(clampedValue / 100, {
        damping: 15,
        stiffness: 90,
      });
    } else {
      progress.value = clampedValue / 100;
    }
  }, [value, animated]);

  const sizeConfig = {
    small: 4,
    medium: 8,
    large: 12,
  };

  const height = sizeConfig[size];

  const variantColors = {
    default: theme.colors.primary,
    success: theme.colors.success,
    warning: theme.colors.warning,
    error: theme.colors.error,
  };

  const barStyle = useAnimatedStyle(() => ({
    width: `${progress.value * 100}%`,
  }));

  return (
    <View style={style}>
      <View
        style={{
          height,
          backgroundColor: theme.colors.border,
          borderRadius: height / 2,
          overflow: "hidden",
        }}
      >
        <Animated.View
          style={[
            {
              height: "100%",
              backgroundColor: variantColors[variant],
              borderRadius: height / 2,
            },
            barStyle,
          ]}
        />
      </View>
      {showLabel && (
        <ThemedText
          variant="caption"
          color="secondary"
          align="right"
          style={{ marginTop: theme.spacing.xs }}
        >
          {Math.round(value)}%
        </ThemedText>
      )}
    </View>
  );
}

// ============================================================================
// Skeleton Loader Component (Enhanced)
// ============================================================================

interface ThemedSkeletonProps {
  width?: number | `${number}%`;
  height?: number | `${number}%`;
  variant?: "text" | "circular" | "rectangular" | "rounded";
  style?: ViewStyle;
}

export function ThemedSkeleton({
  width = "100%",
  height = 20,
  variant = "text",
  style,
}: ThemedSkeletonProps) {
  const { theme } = useTheme();
  const opacity = useSharedValue(0.3);

  React.useEffect(() => {
    opacity.value = withRepeat(
      withSequence(
        withTiming(0.7, { duration: 800 }),
        withTiming(0.3, { duration: 800 }),
      ),
      -1,
      false,
    );
  }, []);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  const getBorderRadius = () => {
    switch (variant) {
      case "circular":
        return typeof height === "number" ? height / 2 : 50;
      case "rectangular":
        return 0;
      case "rounded":
        return theme.borderRadius.md;
      case "text":
      default:
        return theme.borderRadius.xs;
    }
  };

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          backgroundColor: theme.colors.border,
          borderRadius: getBorderRadius(),
        },
        animatedStyle,
        style,
      ]}
    />
  );
}
