/**
 * Performance Monitoring Utility
 *
 * Tracks operation timing, memory usage, and performance metrics.
 * Integrates with logging system and can be connected to analytics platforms.
 *
 * Usage:
 * ```typescript
 * const metric = startPerformanceMetric('loadRecommendations');
 * await fetchData();
 * metric.end();
 *
 * // Or with automatic tracking:
 * await measurePerformance('fetchMenu', async () => {
 *   return await fetchMenuData();
 * });
 * ```
 */

import React from "react";
import { logger } from "./logger";

// For React import

/**
 * FlatList configuration for optimal performance
 * Apply these props to all FlatList components for consistent performance
 *
 * Usage:
 * ```tsx
 * <FlatList
 *   data={items}
 *   renderItem={renderItem}
 *   {...FLATLIST_CONFIG}
 * />
 * ```
 */
export const FLATLIST_CONFIG = {
  /** Number of items to render in initial batch */
  initialNumToRender: 10,
  /** Maximum items to render per batch during scroll */
  maxToRenderPerBatch: 10,
  /** How many items to keep mounted outside viewable area */
  windowSize: 5,
  /** Remove items that are far from viewable area */
  removeClippedSubviews: true,
  /** Update cell height immediately */
  updateCellsBatchingPeriod: 50,
} as const;

/**
 * FlatList config for smaller lists (< 20 items)
 */
export const FLATLIST_CONFIG_SMALL = {
  initialNumToRender: 5,
  maxToRenderPerBatch: 5,
  windowSize: 3,
  removeClippedSubviews: false, // Not needed for small lists
} as const;

/**
 * FlatList config for large lists (100+ items)
 */
export const FLATLIST_CONFIG_LARGE = {
  initialNumToRender: 15,
  maxToRenderPerBatch: 15,
  windowSize: 7,
  removeClippedSubviews: true,
  updateCellsBatchingPeriod: 100,
} as const;

/**
 * FlashList v2 configuration for optimal performance
 * @shopify/flash-list v2 is significantly faster than FlatList
 *
 * Key differences from v1:
 * - estimatedItemSize is no longer needed (auto-measured)
 * - Better recycling and performance out of the box
 * - Memoizing props is more important
 *
 * Usage:
 * ```tsx
 * import { FlashList } from "@shopify/flash-list";
 *
 * <FlashList
 *   data={items}
 *   renderItem={renderItem}
 *   keyExtractor={(item) => item.id}
 *   {...FLASHLIST_CONFIG}
 * />
 * ```
 */
export const FLASHLIST_CONFIG = {
  /** Draw distance for recycling (in dp/px) - larger = smoother but more memory */
  drawDistance: 250,
  /** Estimated average item height — required for optimal recycling. Override per-list for best results. */
  estimatedItemSize: 120,
} as const;

/**
 * FlashList config for lists with variable height items
 */
export const FLASHLIST_CONFIG_VARIABLE = {
  drawDistance: 350,
  estimatedItemSize: 160,
} as const;

/**
 * FlashList config for horizontal lists
 */
export const FLASHLIST_CONFIG_HORIZONTAL = {
  horizontal: true,
  drawDistance: 200,
  showsHorizontalScrollIndicator: false,
  estimatedItemSize: 180,
} as const;

export interface PerformanceMetric {
  name: string;
  startTime: number;
  endTime?: number;
  duration?: number;
  metadata?: Record<string, any>;
}

export interface PerformanceReport {
  averageDuration: number;
  minDuration: number;
  maxDuration: number;
  totalCalls: number;
  lastCall: number;
}

// Store for all performance metrics
const performanceMetrics: PerformanceMetric[] = [];
const performanceReports: Map<string, PerformanceReport> = new Map();

// Configuration
const MAX_METRICS_STORED = 100; // Keep last 100 metrics per operation
const SLOW_OPERATION_THRESHOLD = 1000; // Warn if operation takes >1s

/**
 * Start tracking a performance metric
 */
export function startPerformanceMetric(
  name: string,
  metadata?: Record<string, any>,
): { end: (additionalMetadata?: Record<string, any>) => PerformanceMetric } {
  const startTime = Date.now();

  if (__DEV__) {
    logger.log(`[Performance] 📊 Started: ${name}`);
  }

  return {
    end: (additionalMetadata?: Record<string, any>) => {
      const endTime = Date.now();
      const duration = endTime - startTime;

      const metric: PerformanceMetric = {
        name,
        startTime,
        endTime,
        duration,
        metadata: { ...metadata, ...additionalMetadata },
      };

      // Store metric
      performanceMetrics.push(metric);

      // Trim old metrics if we exceed the limit
      if (performanceMetrics.length > MAX_METRICS_STORED * 10) {
        performanceMetrics.splice(
          0,
          performanceMetrics.length - MAX_METRICS_STORED,
        );
      }

      // Update performance report
      updatePerformanceReport(name, duration);

      // Log in development
      if (__DEV__) {
        const emoji = duration > SLOW_OPERATION_THRESHOLD ? "🐌" : "⚡";
        logger.log(
          `[Performance] ${emoji} Completed: ${name} in ${duration}ms`,
          additionalMetadata,
        );

        // Warn about slow operations
        if (duration > SLOW_OPERATION_THRESHOLD) {
          logger.warn(
            `[Performance] Slow operation detected: ${name} took ${duration}ms (threshold: ${SLOW_OPERATION_THRESHOLD}ms)`,
          );
        }
      }

      return metric;
    },
  };
}

/**
 * Measure performance of an async operation
 */
export async function measurePerformance<T>(
  name: string,
  operation: () => Promise<T>,
  metadata?: Record<string, any>,
): Promise<T> {
  const metric = startPerformanceMetric(name, metadata);

  try {
    const result = await operation();
    metric.end({ success: true });
    return result;
  } catch (error) {
    metric.end({
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    });
    throw error;
  }
}

/**
 * Measure performance of a sync operation
 */
export function measurePerformanceSync<T>(
  name: string,
  operation: () => T,
  metadata?: Record<string, any>,
): T {
  const metric = startPerformanceMetric(name, metadata);

  try {
    const result = operation();
    metric.end({ success: true });
    return result;
  } catch (error) {
    metric.end({
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    });
    throw error;
  }
}

/**
 * Update performance report for an operation
 */
function updatePerformanceReport(name: string, duration: number): void {
  const existing = performanceReports.get(name);

  if (existing) {
    const newReport: PerformanceReport = {
      averageDuration:
        (existing.averageDuration * existing.totalCalls + duration) /
        (existing.totalCalls + 1),
      minDuration: Math.min(existing.minDuration, duration),
      maxDuration: Math.max(existing.maxDuration, duration),
      totalCalls: existing.totalCalls + 1,
      lastCall: Date.now(),
    };
    performanceReports.set(name, newReport);
  } else {
    performanceReports.set(name, {
      averageDuration: duration,
      minDuration: duration,
      maxDuration: duration,
      totalCalls: 1,
      lastCall: Date.now(),
    });
  }
}

/**
 * Get performance report for a specific operation
 */
export function getPerformanceReport(name: string): PerformanceReport | null {
  return performanceReports.get(name) ?? null;
}

/**
 * Get all performance reports
 */
export function getAllPerformanceReports(): Map<string, PerformanceReport> {
  return new Map(performanceReports);
}

/**
 * Get recent metrics for an operation
 */
export function getRecentMetrics(
  name: string,
  count: number = 10,
): PerformanceMetric[] {
  return performanceMetrics.filter((m) => m.name === name).slice(-count);
}

/**
 * Clear all performance data
 */
export function clearPerformanceData(): void {
  performanceMetrics.length = 0;
  performanceReports.clear();
  if (__DEV__) {
    logger.log("[Performance] 🧹 Cleared all performance data");
  }
}

/**
 * Log performance summary to console (dev only)
 */
export function logPerformanceSummary(): void {
  if (!__DEV__) return;

  logger.log("[Performance] 📊 Performance Summary:");
  logger.log("=====================================");

  const reports = Array.from(performanceReports.entries());

  if (reports.length === 0) {
    logger.log("No performance data collected yet.");
    return;
  }

  reports
    .sort((a, b) => b[1].averageDuration - a[1].averageDuration) // Sort by slowest avg
    .forEach(([name, report]) => {
      const emoji =
        report.averageDuration > SLOW_OPERATION_THRESHOLD ? "🐌" : "⚡";
      logger.log(`${emoji} ${name}:`);
      logger.log(`  Avg: ${report.averageDuration.toFixed(2)}ms`);
      logger.log(`  Min: ${report.minDuration}ms`);
      logger.log(`  Max: ${report.maxDuration}ms`);
      logger.log(`  Calls: ${report.totalCalls}`);
      logger.log("---");
    });

  logger.log("=====================================");
}

/**
 * Export performance data for analytics
 * (Can be sent to Firebase, Sentry, etc.)
 */
export function exportPerformanceData(): {
  metrics: PerformanceMetric[];
  reports: Record<string, PerformanceReport>;
  timestamp: number;
} {
  return {
    metrics: [...performanceMetrics],
    reports: Object.fromEntries(performanceReports),
    timestamp: Date.now(),
  };
}

/**
 * React Hook for component render performance
 * Tracks render time and warns about slow renders (>16ms for 60fps)
 */
export function useRenderPerformance(componentName: string) {
  const renderStart = React.useRef(Date.now());

  React.useEffect(() => {
    if (__DEV__) {
      const renderEnd = Date.now();
      const duration = renderEnd - renderStart.current;

      if (duration > 16) {
        // >16ms means dropped frame (60fps)
        logger.warn(
          `[Performance] Slow render: ${componentName} took ${duration}ms (>16ms for 60fps)`,
        );
      }

      // Reset for next render
      renderStart.current = Date.now();
    }
  });
}
