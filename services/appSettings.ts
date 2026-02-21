/**
 * App Settings Service
 *
 * Manages local app settings that don't need to sync to the server.
 * Uses secure storage for persistence.
 *
 * Settings like:
 * - Review image upload toggle
 * - Data saver mode
 * - Other local preferences
 */

import { logger } from "@/utils/logger";
import { secureGet, secureSet } from "./secureStorage";

// Storage keys
const SETTINGS_PREFIX = "app_settings_";

// Default settings
export interface AppSettings {
  /** Whether to allow image uploads in reviews */
  allowReviewImages: boolean;
  /** Whether to show GPS accuracy indicator on map */
  showGpsAccuracy: boolean;
  /** Data saver mode - reduces image quality and prefetching */
  dataSaverMode: boolean;
  /** Auto-sync when connected to WiFi only */
  wifiOnlySync: boolean;
  /** Map style URL */
  mapStyle: "streets" | "satellite" | "satellite-streets" | "light" | "dark";
}

const DEFAULT_SETTINGS: AppSettings = {
  allowReviewImages: true,
  showGpsAccuracy: true,
  dataSaverMode: false,
  wifiOnlySync: false,
  mapStyle: "streets",
};

/**
 * Get a specific setting value
 */
export async function getSetting<K extends keyof AppSettings>(
  key: K,
): Promise<AppSettings[K]> {
  try {
    const value = await secureGet(`${SETTINGS_PREFIX}${key}`);
    if (value === null) {
      return DEFAULT_SETTINGS[key];
    }
    // Parse boolean values
    if (typeof DEFAULT_SETTINGS[key] === "boolean") {
      return (value === "true") as AppSettings[K];
    }
    return value as unknown as AppSettings[K];
  } catch (error) {
    logger.error(`[AppSettings] Error getting setting ${key}:`, error);
    return DEFAULT_SETTINGS[key];
  }
}

/**
 * Set a specific setting value
 */
export async function setSetting<K extends keyof AppSettings>(
  key: K,
  value: AppSettings[K],
): Promise<boolean> {
  try {
    await secureSet(`${SETTINGS_PREFIX}${key}`, String(value));
    logger.log(`[AppSettings] Set ${key} to ${value}`);
    return true;
  } catch (error) {
    logger.error(`[AppSettings] Error setting ${key}:`, error);
    return false;
  }
}

/**
 * Get all settings
 */
export async function getAllSettings(): Promise<AppSettings> {
  try {
    const [
      allowReviewImages,
      showGpsAccuracy,
      dataSaverMode,
      wifiOnlySync,
      mapStyle,
    ] = await Promise.all([
      getSetting("allowReviewImages"),
      getSetting("showGpsAccuracy"),
      getSetting("dataSaverMode"),
      getSetting("wifiOnlySync"),
      getSetting("mapStyle"),
    ]);

    return {
      allowReviewImages,
      showGpsAccuracy,
      dataSaverMode,
      wifiOnlySync,
      mapStyle,
    };
  } catch (error) {
    logger.error("[AppSettings] Error getting all settings:", error);
    return DEFAULT_SETTINGS;
  }
}

/**
 * Reset all settings to defaults
 */
export async function resetSettings(): Promise<boolean> {
  try {
    for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof AppSettings)[]) {
      await setSetting(key, DEFAULT_SETTINGS[key]);
    }
    logger.log("[AppSettings] Settings reset to defaults");
    return true;
  } catch (error) {
    logger.error("[AppSettings] Error resetting settings:", error);
    return false;
  }
}

/**
 * Check if review images are allowed
 * Convenience function for the most common use case
 */
export async function areReviewImagesAllowed(): Promise<boolean> {
  return getSetting("allowReviewImages");
}

/**
 * Toggle review images setting
 */
export async function toggleReviewImages(enabled: boolean): Promise<boolean> {
  return setSetting("allowReviewImages", enabled);
}

/**
 * Get map style URL from style name
 */
export function getMapStyleURL(styleName: AppSettings["mapStyle"]): string {
  const styles = {
    streets: "mapbox://styles/mapbox/streets-v12",
    satellite: "mapbox://styles/mapbox/satellite-v9",
    "satellite-streets": "mapbox://styles/mapbox/satellite-streets-v12",
    light: "mapbox://styles/mapbox/light-v11",
    dark: "mapbox://styles/mapbox/dark-v11",
  };
  return styles[styleName] || styles.streets;
}

/**
 * Get current map style setting
 */
export async function getMapStyle(): Promise<AppSettings["mapStyle"]> {
  return getSetting("mapStyle");
}

/**
 * Set map style
 */
export async function setMapStyle(
  style: AppSettings["mapStyle"],
): Promise<boolean> {
  return setSetting("mapStyle", style);
}

export default {
  getSetting,
  setSetting,
  getAllSettings,
  resetSettings,
  areReviewImagesAllowed,
  toggleReviewImages,
  getMapStyleURL,
  getMapStyle,
  setMapStyle,
};
