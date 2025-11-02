// Themed UI Components for Budget Wise
// Reusable components with consistent styling and dark mode support

import { useTheme } from '@/contexts/ThemeContext';
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
    ActivityIndicator,
    Text as RNText,
    TextInput as RNTextInput,
    TextInputProps as RNTextInputProps,
    TextStyle,
    TouchableOpacity,
    TouchableOpacityProps,
    View,
    ViewStyle,
} from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

// ============================================================================
// Typography Components
// ============================================================================

interface ThemedTextProps {
  children: React.ReactNode;
  style?: TextStyle;
  variant?: 'h1' | 'h2' | 'h3' | 'h4' | 'body' | 'caption' | 'small' | 'title' | 'subtitle';
  color?: 'primary' | 'secondary' | 'tertiary' | 'inverse' | 'error' | 'success';
  weight?: 'regular' | 'medium' | 'semiBold' | 'bold';
  align?: 'left' | 'center' | 'right';
  numberOfLines?: number;
}

export function ThemedText({
  children,
  style,
  variant = 'body',
  color = 'primary',
  weight = 'regular',
  align = 'left',
  numberOfLines,
}: ThemedTextProps) {
  const { theme } = useTheme();

  const variantStyles: Record<string, TextStyle> = {
    h1: {
      fontSize: theme.typography.fontSize['4xl'],
      lineHeight: theme.typography.fontSize['4xl'] * 1.2,
      fontFamily: theme.typography.fontFamily.headingBold,
    },
    h2: {
      fontSize: theme.typography.fontSize['3xl'],
      lineHeight: theme.typography.fontSize['3xl'] * 1.2,
      fontFamily: theme.typography.fontFamily.heading,
    },
    h3: {
      fontSize: theme.typography.fontSize['2xl'],
      lineHeight: theme.typography.fontSize['2xl'] * 1.3,
      fontFamily: theme.typography.fontFamily.heading,
    },
    h4: {
      fontSize: theme.typography.fontSize.xl,
      lineHeight: theme.typography.fontSize.xl * 1.4,
      fontFamily: theme.typography.fontFamily.semiBold,
    },
    title: {
      fontSize: theme.typography.fontSize['3xl'],
      lineHeight: theme.typography.fontSize['3xl'] * 1.2,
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
          flexDirection: 'row',
          alignItems: 'center',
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
            {leftIcon || (icon && (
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
          <View style={{ marginLeft: theme.spacing.sm }}>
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

// ============================================================================
// Button Components
// ============================================================================

interface ThemedButtonProps extends TouchableOpacityProps {
  children: React.ReactNode;
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost';
  size?: 'small' | 'medium' | 'large';
  loading?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  iconPosition?: 'left' | 'right';
  fullWidth?: boolean;
}

export function ThemedButton({
  children,
  variant = 'primary',
  size = 'medium',
  loading = false,
  icon,
  leftIcon,
  rightIcon,
  iconPosition = 'left',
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
    variant === 'primary'
      ? theme.colors.textInverse
      : variant === 'outline' || variant === 'ghost'
      ? theme.colors.primary
      : theme.colors.text;

  const renderLeftIcon = () => {
    if (leftIcon) return leftIcon;
    if (icon && iconPosition === 'left') {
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
    if (icon && iconPosition === 'right') {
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
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: theme.borderRadius.md,
          opacity: disabled || loading ? 0.5 : 1,
        },
        sizeStyles[size],
        variantStyles[variant],
        fullWidth && { width: '100%' },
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
}

export function ThemedCard({ children, style, onPress }: ThemedCardProps) {
  const { theme } = useTheme();

  const CardContent = (
    <View
      style={[
        {
          backgroundColor: theme.colors.surface,
          borderRadius: theme.borderRadius.lg,
          padding: theme.spacing.base,
          borderWidth: 1,
          borderColor: theme.colors.border,
          ...theme.shadows.md,
        },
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
            flexDirection: 'row',
            alignItems: 'center',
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
  variant?: 'success' | 'error' | 'warning' | 'info' | 'neutral';
  style?: ViewStyle;
}

export function ThemedBadge({
  children,
  variant = 'neutral',
  style,
}: ThemedBadgeProps) {
  const { theme } = useTheme();

  const variantColors = {
    success: { bg: theme.colors.primaryPale, text: theme.colors.primary },
    error: { bg: '#FFEBEE', text: theme.colors.error },
    warning: { bg: '#FFF3E0', text: theme.colors.warning },
    info: { bg: '#E3F2FD', text: theme.colors.info },
    neutral: { bg: theme.colors.backgroundSecondary, text: theme.colors.textSecondary },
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
