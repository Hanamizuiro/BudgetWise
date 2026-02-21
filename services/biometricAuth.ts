/**
 * Biometric Authentication Service
 * 
 * Provides Face ID / Touch ID / Fingerprint authentication
 * Like Instagram, banking apps, and other security-conscious apps
 */

import { logger } from '@/utils/logger';
import * as LocalAuthentication from 'expo-local-authentication';
import { Platform } from 'react-native';
import { secureGet, secureRemove, secureSet } from './secureStorage';

// Storage keys
const BIOMETRIC_ENABLED_KEY = 'biometric_auth_enabled';
const BIOMETRIC_PROMPT_SHOWN_KEY = 'biometric_prompt_shown';

export type BiometricType = 'fingerprint' | 'facial' | 'iris' | 'none';

export interface BiometricAuthResult {
  success: boolean;
  error?: string;
  errorCode?: string;
}

export interface BiometricCapabilities {
  isAvailable: boolean;
  biometricTypes: BiometricType[];
  isEnrolled: boolean;
  securityLevel: LocalAuthentication.SecurityLevel;
}

/**
 * Get the device's biometric capabilities
 */
export const getBiometricCapabilities = async (): Promise<BiometricCapabilities> => {
  try {
    // Check if device has biometric hardware
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    
    // Check if user has enrolled biometrics
    const isEnrolled = await LocalAuthentication.isEnrolledAsync();
    
    // Get supported authentication types
    const supportedTypes = await LocalAuthentication.supportedAuthenticationTypesAsync();
    
    // Get security level
    const securityLevel = await LocalAuthentication.getEnrolledLevelAsync();
    
    // Map to our BiometricType
    const biometricTypes: BiometricType[] = supportedTypes.map(type => {
      switch (type) {
        case LocalAuthentication.AuthenticationType.FINGERPRINT:
          return 'fingerprint';
        case LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION:
          return 'facial';
        case LocalAuthentication.AuthenticationType.IRIS:
          return 'iris';
        default:
          return 'none';
      }
    }).filter(type => type !== 'none');

    return {
      isAvailable: hasHardware && isEnrolled,
      biometricTypes,
      isEnrolled,
      securityLevel,
    };
  } catch (error) {
    logger.error('[Biometric] Error checking capabilities:', error);
    return {
      isAvailable: false,
      biometricTypes: [],
      isEnrolled: false,
      securityLevel: LocalAuthentication.SecurityLevel.NONE,
    };
  }
};

/**
 * Get a human-readable name for the biometric type
 */
export const getBiometricTypeName = (types: BiometricType[]): string => {
  if (types.includes('facial')) {
    return Platform.OS === 'ios' ? 'Face ID' : 'Face Recognition';
  }
  if (types.includes('fingerprint')) {
    return Platform.OS === 'ios' ? 'Touch ID' : 'Fingerprint';
  }
  if (types.includes('iris')) {
    return 'Iris Scanner';
  }
  return 'Biometric';
};

/**
 * Authenticate with biometrics
 */
export const authenticateWithBiometrics = async (
  promptMessage?: string
): Promise<BiometricAuthResult> => {
  try {
    const capabilities = await getBiometricCapabilities();
    
    if (!capabilities.isAvailable) {
      return {
        success: false,
        error: 'Biometric authentication is not available on this device',
        errorCode: 'NOT_AVAILABLE',
      };
    }

    const biometricName = getBiometricTypeName(capabilities.biometricTypes);
    
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: promptMessage || `Authenticate with ${biometricName}`,
      fallbackLabel: 'Use Passcode',
      cancelLabel: 'Cancel',
      disableDeviceFallback: false, // Allow passcode fallback
    });

    if (result.success) {
      logger.log('[Biometric] Authentication successful');
      return { success: true };
    }

    // Handle different error types
    let errorMessage = 'Authentication failed';
    let errorCode = 'UNKNOWN';

    const authError = "error" in result ? result.error : undefined;

    if (authError === 'user_cancel') {
      errorMessage = 'Authentication was cancelled';
      errorCode = 'USER_CANCEL';
    } else if (authError === 'user_fallback') {
      errorMessage = 'User chose to use passcode';
      errorCode = 'USER_FALLBACK';
    } else if (authError === 'system_cancel') {
      errorMessage = 'Authentication was cancelled by the system';
      errorCode = 'SYSTEM_CANCEL';
    } else if (authError === 'not_enrolled') {
      errorMessage = 'No biometrics enrolled on this device';
      errorCode = 'NOT_ENROLLED';
    } else if (authError === 'lockout') {
      errorMessage = 'Too many failed attempts. Please try again later.';
      errorCode = 'LOCKOUT';
    } else if (authError === 'authentication_failed') {
      errorMessage = 'Authentication failed. Please try again.';
      errorCode = 'AUTHENTICATION_FAILED';
    }

    logger.warn('[Biometric] Authentication failed:', authError);
    return {
      success: false,
      error: errorMessage,
      errorCode,
    };
  } catch (error) {
    logger.error('[Biometric] Authentication error:', error);
    return {
      success: false,
      error: 'An error occurred during authentication',
      errorCode: 'ERROR',
    };
  }
};

/**
 * Check if biometric authentication is enabled for the app
 */
export const isBiometricEnabled = async (): Promise<boolean> => {
  try {
    const value = await secureGet(BIOMETRIC_ENABLED_KEY);
    return value === 'true';
  } catch {
    return false;
  }
};

/**
 * Enable or disable biometric authentication
 */
export const setBiometricEnabled = async (enabled: boolean): Promise<boolean> => {
  try {
    if (enabled) {
      // Verify biometrics work before enabling
      const result = await authenticateWithBiometrics('Verify to enable biometric login');
      if (!result.success) {
        return false;
      }
    }
    
    await secureSet(BIOMETRIC_ENABLED_KEY, enabled ? 'true' : 'false');
    logger.log('[Biometric] Biometric authentication', enabled ? 'enabled' : 'disabled');
    return true;
  } catch (error) {
    logger.error('[Biometric] Error setting biometric enabled:', error);
    return false;
  }
};

/**
 * Check if we've already shown the biometric setup prompt
 */
export const hasBiometricPromptBeenShown = async (): Promise<boolean> => {
  try {
    const value = await secureGet(BIOMETRIC_PROMPT_SHOWN_KEY);
    return value === 'true';
  } catch {
    return false;
  }
};

/**
 * Mark that we've shown the biometric setup prompt
 */
export const markBiometricPromptShown = async (): Promise<void> => {
  await secureSet(BIOMETRIC_PROMPT_SHOWN_KEY, 'true');
};

/**
 * Reset biometric settings (e.g., on logout)
 */
export const resetBiometricSettings = async (): Promise<void> => {
  try {
    await secureRemove(BIOMETRIC_ENABLED_KEY);
    await secureRemove(BIOMETRIC_PROMPT_SHOWN_KEY);
    logger.log('[Biometric] Settings reset');
  } catch (error) {
    logger.error('[Biometric] Error resetting settings:', error);
  }
};

export default {
  getBiometricCapabilities,
  getBiometricTypeName,
  authenticateWithBiometrics,
  isBiometricEnabled,
  setBiometricEnabled,
  hasBiometricPromptBeenShown,
  markBiometricPromptShown,
  resetBiometricSettings,
};
