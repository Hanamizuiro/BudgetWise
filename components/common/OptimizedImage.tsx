/**
 * OptimizedImage Component
 * 
 * A drop-in replacement for React Native's Image component that provides:
 * - Automatic caching (like Instagram, Twitter)
 * - Blur placeholder while loading (like Medium)
 * - WebP support for smaller file sizes
 * - Error handling with fallback
 * - Progressive loading
 * 
 * Uses expo-image under the hood for best performance
 */

import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { logger } from "@/utils/logger";
import { getImagePolicy, ImageUsage } from "@/utils/imagePolicy";
import { buildOptimizedImageUrl } from "@/utils/imagePipeline";
import { Ionicons } from "@expo/vector-icons";
import { Image, ImageContentFit, ImageSource, ImageStyle } from "expo-image";
import React, { useMemo, useState } from "react";
import {
    ActivityIndicator,
    StyleProp,
    StyleSheet,
    View,
    ViewStyle,
} from "react-native";

// Blurhash placeholder - a neutral gray that works for most images
const DEFAULT_BLURHASH = "L6PZfSi_.AyE_3t7t7R**0o#DgR4";

// Cache policy options
export type CachePolicy = "none" | "disk" | "memory" | "memory-disk";

interface OptimizedImageProps {
  /** Image source - can be a URL string, require(), or ImageSource object */
  source: string | ImageSource | number;
  /** Image style */
  style?: StyleProp<ImageStyle>;
  /** Container style */
  containerStyle?: StyleProp<ViewStyle>;
  /** How the image should be resized to fit its container */
  contentFit?: ImageContentFit;
  /** Placeholder blurhash string (generates while loading) */
  placeholder?: string;
  /** Show a loading spinner while the image loads */
  showLoadingSpinner?: boolean;
  /** Show placeholder blur effect */
  showPlaceholder?: boolean;
  /** Transition duration in ms (0 to disable) */
  transition?: number;
  /** Cache policy */
  cachePolicy?: CachePolicy;
  /** Image usage type to apply default cache/sizing policy */
  usage?: ImageUsage;
  /** Called when image finishes loading */
  onLoad?: () => void;
  /** Called when image fails to load */
  onError?: (error: Error) => void;
  /** Alt text for accessibility */
  alt?: string;
  /** Whether image can be recycled (for lists) */
  recyclingKey?: string;
  /** Priority for loading (useful in lists) */
  priority?: "low" | "normal" | "high";
  /** Fallback icon to show on error */
  fallbackIcon?: keyof typeof Ionicons.glyphMap;
  /** Fallback icon size */
  fallbackIconSize?: number;
}

const OptimizedImage: React.FC<OptimizedImageProps> = ({
  source,
  style,
  containerStyle,
  contentFit = "cover",
  placeholder = DEFAULT_BLURHASH,
  showLoadingSpinner = false,
  showPlaceholder = true,
  transition,
  cachePolicy,
  usage = "thumbnail",
  onLoad,
  onError,
  alt,
  recyclingKey,
  priority,
  fallbackIcon = "image-outline",
  fallbackIconSize = 32,
}) => {
  const { theme } = useTheme();
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const policy = getImagePolicy(usage);

  // Convert string URL to ImageSource format
  const imageSource: ImageSource | number = useMemo(() => {
    if (typeof source !== "string") {
      return source;
    }

    return {
      uri: buildOptimizedImageUrl(source, usage),
    };
  }, [source, usage]);

  // Handle empty or invalid source
  const isValidSource =
    source &&
    (typeof source === "number" ||
      (typeof source === "string" && source.trim() !== "") ||
      (typeof source === "object" && source.uri));

  const handleLoadStart = () => {
    setIsLoading(true);
    setHasError(false);
  };

  const handleLoad = () => {
    setIsLoading(false);
    onLoad?.();
  };

  const handleError = (error: { error: string }) => {
    setIsLoading(false);
    setHasError(true);
    onError?.(new Error(error.error));
  };

  // Show fallback if no valid source or error
  if (!isValidSource || hasError) {
    return (
      <View
        style={[
          styles.fallbackContainer,
          { backgroundColor: theme.colors.surface },
          containerStyle,
          style as ViewStyle,
        ]}
      >
        <Ionicons
          name={fallbackIcon}
          size={fallbackIconSize}
          color={theme.colors.textSecondary}
        />
      </View>
    );
  }

  return (
    <View style={[styles.container, containerStyle]}>
      <Image
        source={imageSource}
        style={[styles.image, style]}
        contentFit={contentFit}
        placeholder={showPlaceholder ? { blurhash: placeholder } : undefined}
        placeholderContentFit="cover"
        transition={transition ?? policy.transition}
        cachePolicy={cachePolicy ?? policy.cachePolicy}
        onLoadStart={handleLoadStart}
        onLoad={handleLoad}
        onError={handleError}
        accessibilityLabel={alt}
        recyclingKey={recyclingKey}
        priority={priority ?? policy.priority}
        allowDownscaling={policy.allowDownscaling}
      />

      {/* Loading spinner overlay */}
      {isLoading && showLoadingSpinner && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="small" color={theme.colors.primary} />
        </View>
      )}
    </View>
  );
};

/**
 * Preload images for faster display
 * Useful for prefetching images that will be displayed soon
 */
export const prefetchImages = async (urls: string[]): Promise<void> => {
  try {
    await Image.prefetch(urls);
  } catch (error) {
    logger.warn("[OptimizedImage] Prefetch failed:", error);
  }
};

/**
 * Clear the image cache
 * Useful for freeing up storage or forcing fresh images
 */
export const clearImageCache = async (): Promise<void> => {
  try {
    await Image.clearDiskCache();
    await Image.clearMemoryCache();
  } catch (error) {
    logger.warn("[OptimizedImage] Cache clear failed:", error);
  }
};

/**
 * Get cache size information
 */
export const getCacheSize = async (): Promise<number> => {
  // expo-image doesn't expose cache size directly.
  return 0;
};

const styles = StyleSheet.create({
  container: {
    overflow: "hidden",
  },
  image: {
    width: "100%",
    height: "100%",
  },
  fallbackContainer: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0, 0, 0, 0.1)",
  },
});

export default OptimizedImage;
