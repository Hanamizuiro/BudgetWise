/**
 * Accessibility Utilities
 * Helpers for creating accessible React Native components
 */

import {
  AccessibilityRole,
  AccessibilityState,
  Insets,
  Platform,
  ViewStyle,
} from "react-native";
import { logger } from "./logger";

// ============================================================================
// Types
// ============================================================================

export interface AccessibilityProps {
  accessibilityLabel?: string;
  accessibilityHint?: string;
  accessibilityRole?: AccessibilityRole;
  accessibilityState?: AccessibilityState;
  accessible?: boolean;
  importantForAccessibility?: "auto" | "yes" | "no" | "no-hide-descendants";
}

export const MIN_TOUCH_TARGET_SIZE = 44;
export const DEFAULT_TOUCH_HIT_SLOP: Insets = {
  top: 10,
  bottom: 10,
  left: 10,
  right: 10,
};

// ============================================================================
// Accessibility Label Generators
// ============================================================================

/**
 * Generate accessibility label for a restaurant card
 */
export const restaurantCardLabel = (
  name: string,
  rating?: number,
  priceRange?: string,
  distance?: string
): string => {
  const parts = [name];

  if (rating !== undefined) {
    parts.push(`Rating ${rating.toFixed(1)} out of 5 stars`);
  }

  if (priceRange) {
    parts.push(`Price range ${priceRange}`);
  }

  if (distance) {
    parts.push(`${distance} away`);
  }

  return parts.join(", ");
};

/**
 * Generate accessibility label for a menu item
 */
export const menuItemLabel = (
  name: string,
  price: number,
  description?: string,
  isAvailable?: boolean,
  calories?: number
): string => {
  const parts = [name];
  parts.push(`${price} pesos`);

  if (description) {
    parts.push(description);
  }

  if (calories) {
    parts.push(`${calories} calories`);
  }

  if (isAvailable === false) {
    parts.push("Currently unavailable");
  }

  return parts.join(", ");
};

/**
 * Generate accessibility label for a rating display
 */
export const ratingLabel = (rating: number, maxRating: number = 5): string => {
  return `${rating.toFixed(1)} out of ${maxRating} stars`;
};

/**
 * Generate accessibility label for a review
 */
export const reviewLabel = (
  userName: string,
  rating: number,
  date: string,
  hasComment: boolean
): string => {
  const parts = [`Review by ${userName}`, `${rating} stars`, `Posted ${date}`];

  if (hasComment) {
    parts.push("Has comment");
  }

  return parts.join(", ");
};

/**
 * Generate accessibility label for price display
 */
export const priceLabel = (price: number, currency: string = "₱"): string => {
  void currency;
  return `${price} pesos`;
};

/**
 * Generate accessibility label for a toggle/switch
 */
export const toggleLabel = (
  featureName: string,
  isEnabled: boolean
): string => {
  return `${featureName}, ${isEnabled ? "enabled" : "disabled"}`;
};

/**
 * Generate accessibility label for a navigation item
 */
export const navItemLabel = (
  name: string,
  isSelected: boolean,
  badgeCount?: number
): string => {
  const parts = [name];

  if (isSelected) {
    parts.push("selected");
  }

  if (badgeCount && badgeCount > 0) {
    parts.push(`${badgeCount} notifications`);
  }

  return parts.join(", ");
};

/**
 * Generate accessibility label for a stat/metric
 */
export const statLabel = (label: string, value: string | number): string => {
  return `${label}: ${value}`;
};

// ============================================================================
// Accessibility Props Builders
// ============================================================================

/**
 * Build props for a button
 */
export const buttonA11yProps = (
  label: string,
  hint?: string,
  disabled?: boolean
): AccessibilityProps => ({
  accessible: true,
  accessibilityRole: "button",
  accessibilityLabel: label,
  accessibilityHint: hint,
  accessibilityState: { disabled },
});

/**
 * Build props for a link
 */
export const linkA11yProps = (
  label: string,
  hint?: string
): AccessibilityProps => ({
  accessible: true,
  accessibilityRole: "link",
  accessibilityLabel: label,
  accessibilityHint: hint,
});

/**
 * Build props for an image
 */
export const imageA11yProps = (description: string): AccessibilityProps => ({
  accessible: true,
  accessibilityRole: "image",
  accessibilityLabel: description,
});

/**
 * Build props for a checkbox/toggle
 */
export const checkboxA11yProps = (
  label: string,
  isChecked: boolean,
  hint?: string
): AccessibilityProps => ({
  accessible: true,
  accessibilityRole: "checkbox",
  accessibilityLabel: label,
  accessibilityHint: hint,
  accessibilityState: { checked: isChecked },
});

/**
 * Build props for a switch
 */
export const switchA11yProps = (
  label: string,
  isOn: boolean,
  hint?: string
): AccessibilityProps => ({
  accessible: true,
  accessibilityRole: "switch",
  accessibilityLabel: label,
  accessibilityHint: hint,
  accessibilityState: { checked: isOn },
});

/**
 * Build props for a header/title
 */
export const headerA11yProps = (_level?: number): AccessibilityProps => ({
  accessible: true,
  accessibilityRole: "header",
});

/**
 * Build props for a text input
 */
export const textInputA11yProps = (
  label: string,
  hint?: string,
  error?: string
): AccessibilityProps => ({
  accessible: true,
  accessibilityLabel: label,
  accessibilityHint: hint || (error ? `Error: ${error}` : undefined),
});

/**
 * Build props for a search input
 */
export const searchInputA11yProps = (
  placeholder?: string
): AccessibilityProps => ({
  accessible: true,
  accessibilityRole: "search",
  accessibilityLabel: placeholder || "Search",
});

/**
 * Build props for an alert/notification
 */
export const alertA11yProps = (message: string): AccessibilityProps => ({
  accessible: true,
  accessibilityRole: "alert",
  accessibilityLabel: message,
});

/**
 * Build props for a tab bar item
 */
export const tabA11yProps = (
  label: string,
  isSelected: boolean,
  index: number,
  total: number
): AccessibilityProps => ({
  accessible: true,
  accessibilityRole: "tab",
  accessibilityLabel: `${label}, tab ${index + 1} of ${total}`,
  accessibilityState: { selected: isSelected },
});

/**
 * Build props for a menu/dropdown item
 */
export const menuItemA11yProps = (label: string): AccessibilityProps => ({
  accessible: true,
  accessibilityRole: "menuitem",
  accessibilityLabel: label,
});

/**
 * Build props for a slider
 */
export const sliderA11yProps = (
  label: string,
  value: number,
  min: number,
  max: number
): AccessibilityProps => ({
  accessible: true,
  accessibilityRole: "adjustable",
  accessibilityLabel: `${label}, ${value} out of ${max}`,
});

/**
 * Build props for a progress indicator
 */
export const progressA11yProps = (
  label: string,
  progress?: number
): AccessibilityProps => ({
  accessible: true,
  accessibilityRole: "progressbar",
  accessibilityLabel:
    progress !== undefined
      ? `${label}, ${Math.round(progress * 100)}% complete`
      : label,
});

// ============================================================================
// Announce Helpers
// ============================================================================

/**
 * Announce a message to screen readers (for dynamic content)
 * Note: This is a simplified version; for production use AccessibilityInfo.announceForAccessibility
 */
export const announceMessage = (message: string): void => {
  // Import and use in components:
  // import { AccessibilityInfo } from 'react-native';
  // AccessibilityInfo.announceForAccessibility(message);
  logger.log(`[A11y Announce]: ${message}`);
};

// ============================================================================
// Accessibility Helpers
// ============================================================================

/**
 * Check if screen reader is active (for components)
 * Use: const isScreenReader = await isScreenReaderEnabled();
 */
export const isScreenReaderEnabled = async (): Promise<boolean> => {
  // Import and use:
  // import { AccessibilityInfo } from 'react-native';
  // return await AccessibilityInfo.isScreenReaderEnabled();
  return false;
};

/**
 * Generate unique ID for accessibility (for linking labels to inputs)
 */
export const generateA11yId = (prefix: string): string => {
  return `${prefix}-${Math.random().toString(36).substr(2, 9)}`;
};

/**
 * Format currency for screen readers
 */
export const formatCurrencyForA11y = (
  amount: number,
  currency: string = "PHP"
): string => {
  if (currency === "PHP" || currency === "₱") {
    return `${amount} Philippine pesos`;
  }
  return `${amount} ${currency}`;
};

/**
 * Format distance for screen readers
 */
export const formatDistanceForA11y = (
  distance: number,
  unit: "km" | "m" = "km"
): string => {
  if (unit === "km") {
    return `${distance} kilometers`;
  }
  return `${distance} meters`;
};

/**
 * Format date for screen readers
 */
export const formatDateForA11y = (date: Date | string): string => {
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
};

/**
 * Format time for screen readers
 */
export const formatTimeForA11y = (date: Date | string): string => {
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
};

// ============================================================================
// Platform-specific helpers
// ============================================================================

/**
 * Get platform-appropriate accessibility hint format
 */
export const getPlatformHint = (
  iosHint: string,
  androidHint: string
): string => {
  return Platform.OS === "ios" ? iosHint : androidHint;
};

/**
 * Combine multiple accessibility labels
 */
export const combineLabels = (...labels: (string | undefined)[]): string => {
  return labels.filter(Boolean).join(", ");
};

/**
 * Enforce minimum touch target size (WCAG / mobile a11y guidance)
 */
export const minTouchTargetStyle = (
  size: number = MIN_TOUCH_TARGET_SIZE
): ViewStyle => ({
  minWidth: size,
  minHeight: size,
});

// ============================================================================
// Contrast helpers
// ============================================================================

const clamp = (n: number, min: number, max: number) =>
  Math.min(Math.max(n, min), max);

const parseRgbString = (color: string): [number, number, number] | null => {
  const match = color
    .trim()
    .match(/^rgba?\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)/i);

  if (!match) return null;

  return [
    clamp(Number(match[1]), 0, 255),
    clamp(Number(match[2]), 0, 255),
    clamp(Number(match[3]), 0, 255),
  ];
};

const parseHexColor = (color: string): [number, number, number] | null => {
  const hex = color.trim().replace("#", "");
  if (![3, 6].includes(hex.length)) return null;

  const fullHex =
    hex.length === 3
      ? `${hex[0]}${hex[0]}${hex[1]}${hex[1]}${hex[2]}${hex[2]}`
      : hex;

  const r = Number.parseInt(fullHex.slice(0, 2), 16);
  const g = Number.parseInt(fullHex.slice(2, 4), 16);
  const b = Number.parseInt(fullHex.slice(4, 6), 16);

  if ([r, g, b].some((v) => Number.isNaN(v))) return null;
  return [r, g, b];
};

const parseColorToRgb = (color: string): [number, number, number] | null => {
  if (!color) return null;
  return parseHexColor(color) ?? parseRgbString(color);
};

const toRelativeLuminance = (channel: number): number => {
  const c = channel / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

export const getContrastRatio = (
  foreground: string,
  background: string
): number | null => {
  const fg = parseColorToRgb(foreground);
  const bg = parseColorToRgb(background);
  if (!fg || !bg) return null;

  const fgLum =
    0.2126 * toRelativeLuminance(fg[0]) +
    0.7152 * toRelativeLuminance(fg[1]) +
    0.0722 * toRelativeLuminance(fg[2]);
  const bgLum =
    0.2126 * toRelativeLuminance(bg[0]) +
    0.7152 * toRelativeLuminance(bg[1]) +
    0.0722 * toRelativeLuminance(bg[2]);

  const lighter = Math.max(fgLum, bgLum);
  const darker = Math.min(fgLum, bgLum);
  return (lighter + 0.05) / (darker + 0.05);
};

export const warnIfLowContrast = (
  foreground: string,
  background: string,
  context: string,
  minRatio: number = 4.5
): void => {
  if (!__DEV__) return;
  const ratio = getContrastRatio(foreground, background);
  if (ratio === null) return;

  if (ratio < minRatio) {
    logger.warn(
      `[A11y Contrast] ${context} has low contrast ratio ${ratio.toFixed(2)} (< ${minRatio}).`,
      { foreground, background },
    );
  }
};
