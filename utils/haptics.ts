/**
 * Haptic Feedback Utility
 * Provides consistent haptic feedback across the app
 * Industry Standard: Used by Instagram, Twitter, TikTok for better UX
 */

import { FEATURES } from '@/constants/config';
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
import { logger } from './logger';

/**
 * Check if haptics are supported on the device
 */
const isHapticsSupported = Platform.OS === 'ios' || Platform.OS === 'android';

/**
 * Light impact - for small UI interactions
 * Use for: taps, toggles, small selections
 */
export const lightImpact = async (): Promise<void> => {
  if (!FEATURES.ENABLE_HAPTIC_FEEDBACK || !isHapticsSupported) return;
  
  try {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  } catch (error) {
    logger.warn('[Haptics] Light impact failed:', error);
  }
};

/**
 * Medium impact - for standard interactions
 * Use for: button presses, card selections, navigation
 */
export const mediumImpact = async (): Promise<void> => {
  if (!FEATURES.ENABLE_HAPTIC_FEEDBACK || !isHapticsSupported) return;
  
  try {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  } catch (error) {
    logger.warn('[Haptics] Medium impact failed:', error);
  }
};

/**
 * Heavy impact - for significant actions
 * Use for: pull-to-refresh, important confirmations, deletions
 */
export const heavyImpact = async (): Promise<void> => {
  if (!FEATURES.ENABLE_HAPTIC_FEEDBACK || !isHapticsSupported) return;
  
  try {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
  } catch (error) {
    logger.warn('[Haptics] Heavy impact failed:', error);
  }
};

/**
 * Success notification - for successful operations
 * Use for: successful saves, completions, confirmations
 */
export const successNotification = async (): Promise<void> => {
  if (!FEATURES.ENABLE_HAPTIC_FEEDBACK || !isHapticsSupported) return;
  
  try {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  } catch (error) {
    logger.warn('[Haptics] Success notification failed:', error);
  }
};

/**
 * Warning notification - for warnings or invalid actions
 * Use for: form validation errors, warnings
 */
export const warningNotification = async (): Promise<void> => {
  if (!FEATURES.ENABLE_HAPTIC_FEEDBACK || !isHapticsSupported) return;
  
  try {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  } catch (error) {
    logger.warn('[Haptics] Warning notification failed:', error);
  }
};

/**
 * Error notification - for errors and failures
 * Use for: operation failures, critical errors
 */
export const errorNotification = async (): Promise<void> => {
  if (!FEATURES.ENABLE_HAPTIC_FEEDBACK || !isHapticsSupported) return;
  
  try {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
  } catch (error) {
    logger.warn('[Haptics] Error notification failed:', error);
  }
};

/**
 * Selection feedback - for picker/selector changes
 * Use for: scrolling through options, changing selections
 */
export const selectionFeedback = async (): Promise<void> => {
  if (!FEATURES.ENABLE_HAPTIC_FEEDBACK || !isHapticsSupported) return;
  
  try {
    await Haptics.selectionAsync();
  } catch (error) {
    logger.warn('[Haptics] Selection feedback failed:', error);
  }
};

/**
 * Convenience object for easier imports
 */
export const haptics = {
  light: lightImpact,
  medium: mediumImpact,
  heavy: heavyImpact,
  success: successNotification,
  warning: warningNotification,
  error: errorNotification,
  selection: selectionFeedback,
};

export default haptics;
