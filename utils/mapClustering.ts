/**
 * Map Clustering Utilities
 * Provides GeoJSON conversion and affordability calculations for Mapbox clustering
 */

import { CampusServiceCategory, DiningSpot, SpotType } from "@/types";

/**
 * GeoJSON Feature for a dining spot marker
 */
export interface DiningSpotFeature {
  type: "Feature";
  geometry: {
    type: "Point";
    coordinates: [number, number]; // [longitude, latitude]
  };
  properties: {
    id: string;
    name: string;
    minPrice: number | null;
    maxPrice: number | null;
    priceRange: number;
    averageRating: number;
    totalReviews: number;
    foodCategory: string | null;
    // Affordability score (0-1): lower price = higher score
    affordabilityScore: number;
    // Price tier for color coding: 1=budget, 2=moderate, 3=premium, 4=expensive
    priceTier: number;
    // Spot type: 'dining' or 'campus_service'
    spotType: SpotType;
    // Service category for campus services
    serviceCategory: CampusServiceCategory | null;
  };
}

/**
 * GeoJSON FeatureCollection for all dining spots
 */
export interface DiningSpotsFeatureCollection {
  type: "FeatureCollection";
  features: DiningSpotFeature[];
}

/**
 * Calculate affordability score (0-1) based on min_price
 * Lower prices get higher scores (more affordable)
 *
 * Score distribution:
 * - ₱0-50: 1.0 (very affordable)
 * - ₱51-100: 0.75
 * - ₱101-200: 0.5
 * - ₱201-400: 0.25
 * - ₱400+: 0.1
 */
export const calculateAffordabilityScore = (
  minPrice: number | null
): number => {
  if (minPrice === null || minPrice === 0) return 0.8; // Default to affordable if unknown
  if (minPrice <= 50) return 1.0;
  if (minPrice <= 100) return 0.75;
  if (minPrice <= 200) return 0.5;
  if (minPrice <= 400) return 0.25;
  return 0.1;
};

/**
 * Determine price tier (1-4) for color coding
 * 1 = Budget (green), 2 = Moderate (yellow), 3 = Premium (orange), 4 = Expensive (red)
 */
export const getPriceTier = (
  minPrice: number | null,
  priceRange: number
): number => {
  // Use price_range if min_price not available
  if (minPrice === null) return priceRange || 1;

  if (minPrice <= 50) return 1;
  if (minPrice <= 100) return 2;
  if (minPrice <= 200) return 3;
  return 4;
};

/**
 * Convert DiningSpot array to GeoJSON FeatureCollection for Mapbox clustering
 */
export const convertToGeoJSON = (
  spots: DiningSpot[]
): DiningSpotsFeatureCollection => {
  const features: DiningSpotFeature[] = spots
    .filter(
      (spot) =>
        // Filter out spots with invalid coordinates
        spot.latitude &&
        spot.longitude &&
        !isNaN(spot.latitude) &&
        !isNaN(spot.longitude)
    )
    .map((spot) => ({
      type: "Feature" as const,
      geometry: {
        type: "Point" as const,
        coordinates: [spot.longitude, spot.latitude],
      },
      properties: {
        id: spot.id,
        name: spot.name,
        minPrice: spot.min_price,
        maxPrice: spot.max_price,
        priceRange: spot.price_range,
        averageRating: spot.average_rating,
        totalReviews: spot.total_reviews,
        foodCategory: spot.food_category,
        affordabilityScore: calculateAffordabilityScore(spot.min_price),
        priceTier: getPriceTier(spot.min_price, spot.price_range),
        spotType: spot.spot_type || "dining",
        serviceCategory: spot.service_category || null,
      },
    }));

  return {
    type: "FeatureCollection",
    features,
  };
};

/**
 * Get color for price tier
 * Used for individual markers and cluster aggregation
 */
export const getPriceTierColor = (tier: number): string => {
  switch (tier) {
    case 1:
      return "#4CAF50"; // Green - Budget friendly
    case 2:
      return "#FFC107"; // Yellow/Amber - Moderate
    case 3:
      return "#FF9800"; // Orange - Premium
    case 4:
      return "#F44336"; // Red - Expensive
    default:
      return "#4CAF50";
  }
};

/**
 * Cluster circle sizes based on point count
 */
export const CLUSTER_CIRCLE_SIZES = {
  small: { maxCount: 10, size: 30 },
  medium: { maxCount: 50, size: 40 },
  large: { maxCount: 100, size: 50 },
  extraLarge: { size: 60 },
};

/**
 * Mapbox expression for cluster circle radius
 * Increases size based on point_count
 */
export const clusterCircleRadius = [
  "step",
  ["get", "point_count"],
  CLUSTER_CIRCLE_SIZES.small.size / 2, // Default (< 10 points)
  10,
  CLUSTER_CIRCLE_SIZES.medium.size / 2, // 10-49 points
  50,
  CLUSTER_CIRCLE_SIZES.large.size / 2, // 50-99 points
  100,
  CLUSTER_CIRCLE_SIZES.extraLarge.size / 2, // 100+ points
];

/**
 * Mapbox expression for cluster circle color
 * Based on average affordability of clustered points (greener = more affordable)
 */
export const clusterCircleColor = [
  "step",
  ["get", "point_count"],
  "#4CAF50", // Small clusters - green
  10,
  "#8BC34A", // Medium clusters - light green
  50,
  "#FFC107", // Large clusters - amber
  100,
  "#FF9800", // Very large clusters - orange
];

/**
 * Heatmap configuration for affordability visualization
 * Higher weight = more affordable (shows green hotspots for budget areas)
 */
export const heatmapConfig = {
  // Heatmap weight based on affordability score
  heatmapWeight: [
    "interpolate",
    ["linear"],
    ["get", "affordabilityScore"],
    0,
    0.1,
    0.5,
    0.5,
    1,
    1,
  ],
  // Heatmap intensity increases with zoom
  heatmapIntensity: ["interpolate", ["linear"], ["zoom"], 0, 0, 9, 1],
  // Color ramp: blue (expensive) -> green (affordable)
  heatmapColor: [
    "interpolate",
    ["linear"],
    ["heatmap-density"],
    0,
    "rgba(0, 0, 0, 0)",
    0.2,
    "rgba(103, 58, 183, 0.4)", // Purple - sparse
    0.4,
    "rgba(33, 150, 243, 0.5)", // Blue
    0.6,
    "rgba(76, 175, 80, 0.6)", // Green - affordable
    0.8,
    "rgba(139, 195, 74, 0.7)", // Light green
    1,
    "rgba(205, 220, 57, 0.8)", // Lime - very affordable hotspot
  ],
  // Heatmap radius
  heatmapRadius: ["interpolate", ["linear"], ["zoom"], 0, 2, 9, 20],
  // Fade out heatmap at higher zoom levels (show markers instead)
  heatmapOpacity: ["interpolate", ["linear"], ["zoom"], 13, 0.8, 16, 0],
};

/**
 * Get color for campus service category
 * Used for differentiating service types on the map
 */
export const getServiceCategoryColor = (
  category: CampusServiceCategory | null
): string => {
  switch (category) {
    case "printing":
      return "#2196F3"; // Blue
    case "photocopy":
      return "#03A9F4"; // Light Blue
    case "souvenir":
      return "#9C27B0"; // Purple
    case "laundry":
      return "#00BCD4"; // Cyan
    case "school_supplies":
      return "#FF5722"; // Deep Orange
    case "services":
      return "#607D8B"; // Blue Grey
    case "other":
    default:
      return "#795548"; // Brown
  }
};

/**
 * Campus service marker color - distinct from food markers
 */
export const CAMPUS_SERVICE_COLOR = "#3F51B5"; // Indigo - distinct from green food markers
