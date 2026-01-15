/**
 * Accessibility Utilities
 * Helpers for creating accessible React Native components
 */

import { AccessibilityRole, AccessibilityState, Platform } from "react-native";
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
export const headerA11yProps = (level?: number): AccessibilityProps => ({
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
