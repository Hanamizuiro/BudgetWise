/**
 * 3D Buildings Layer Component
 *
 * Renders 3D building extrusions on the map using Mapbox's
 * fill-extrusion layer. Shows building heights when zoomed in.
 *
 * Features:
 * - Automatic height-based extrusion
 * - Theme-aware coloring
 * - Zoom-based visibility (only shows at high zoom)
 * - Smooth animations
 */

import { useThemeCompat as useTheme } from "@/stores/themeStore";
import React, { useMemo } from "react";

// Note: These are imported dynamically in map.tsx to handle web fallback
// This component expects the Mapbox components to be passed as props or
// uses the global imports from the parent map component

interface Buildings3DLayerProps {
  /** Whether to show 3D buildings */
  visible?: boolean;
  /** Minimum zoom level to show buildings (default: 15) */
  minZoom?: number;
  /** Maximum building height in meters (for capping) */
  maxHeight?: number;
  /** Building opacity (0-1) */
  opacity?: number;
  /** FillExtrusionLayer component from @rnmapbox/maps */
  FillExtrusionLayer: any;
  /** VectorSource component from @rnmapbox/maps */
  VectorSource?: any;
}

/**
 * 3D Buildings configuration for Mapbox composite source
 * Uses the 'building' layer from Mapbox Streets v8 tileset
 */
export const BUILDINGS_CONFIG = {
  sourceId: "composite",
  sourceLayerID: "building",
  minZoomLevel: 15,
  defaultOpacity: 0.6,
  lightPresets: {
    day: {
      color: "#aab7c4",
      baseColor: "#dfe4ea",
    },
    night: {
      color: "#1a1a2e",
      baseColor: "#16213e",
    },
  },
};

/**
 * Style expressions for building height
 * Uses building height data when available, falls back to levels * 3m
 */
export const buildingHeightExpression = [
  "interpolate",
  ["linear"],
  ["zoom"],
  15,
  0,
  15.5,
  ["get", "height"],
];

export const buildingBaseExpression = ["get", "min_height"];

/**
 * 3D Buildings Layer Component
 *
 * @example
 * ```tsx
 * <Buildings3DLayer
 *   visible={show3DBuildings}
 *   FillExtrusionLayer={FillExtrusionLayer}
 * />
 * ```
 */
const Buildings3DLayer: React.FC<Buildings3DLayerProps> = ({
  visible = true,
  minZoom = 15,
  maxHeight = 200,
  opacity = 0.6,
  FillExtrusionLayer,
}) => {
  const { theme, isDark } = useTheme();

  // Get colors based on theme
  const colors = useMemo(() => {
    if (isDark) {
      return BUILDINGS_CONFIG.lightPresets.night;
    }
    return BUILDINGS_CONFIG.lightPresets.day;
  }, [isDark]);

  // Building color expression - varies by height for visual depth
  const colorExpression = useMemo(
    () => [
      "interpolate",
      ["linear"],
      ["get", "height"],
      0,
      colors.baseColor,
      50,
      colors.color,
      100,
      colors.color,
    ],
    [colors],
  );

  if (!visible || !FillExtrusionLayer) {
    return null;
  }

  return (
    <FillExtrusionLayer
      id="3d-buildings"
      sourceID="composite"
      sourceLayerID="building"
      minZoomLevel={minZoom}
      filter={["==", ["get", "extrude"], "true"]}
      style={{
        fillExtrusionColor: colorExpression,
        fillExtrusionHeight: buildingHeightExpression,
        fillExtrusionBase: buildingBaseExpression,
        fillExtrusionOpacity: opacity,
        fillExtrusionVerticalGradient: true,
      }}
    />
  );
};

export default Buildings3DLayer;

/**
 * Hook to get 3D building layer style configuration
 * Use this if you prefer to configure the layer directly in map.tsx
 */
export function use3DBuildingsStyle(isDark: boolean, opacity: number = 0.6) {
  const colors = isDark
    ? BUILDINGS_CONFIG.lightPresets.night
    : BUILDINGS_CONFIG.lightPresets.day;

  return {
    id: "3d-buildings",
    sourceID: "composite",
    sourceLayerID: "building",
    minZoomLevel: 15,
    filter: ["==", ["get", "extrude"], "true"],
    style: {
      fillExtrusionColor: [
        "interpolate",
        ["linear"],
        ["get", "height"],
        0,
        colors.baseColor,
        50,
        colors.color,
        100,
        colors.color,
      ],
      fillExtrusionHeight: buildingHeightExpression,
      fillExtrusionBase: buildingBaseExpression,
      fillExtrusionOpacity: opacity,
      fillExtrusionVerticalGradient: true,
    },
  };
}

/**
 * Campus-specific building highlighting
 * Can be used to highlight specific buildings (e.g., Valencia Hall)
 */
export const CAMPUS_BUILDING_HIGHLIGHTS: Record<
  string,
  { name: string; color: string }
> = {
  valencia_hall: {
    name: "Valencia Hall (Canteen)",
    color: "#22c55e",
  },
  carpio_hall: {
    name: "Carpio Hall",
    color: "#3b82f6",
  },
  roxas_hall: {
    name: "Roxas Hall",
    color: "#8b5cf6",
  },
  chtm_building: {
    name: "CHTM Building",
    color: "#f59e0b",
  },
  nstp_building: {
    name: "NSTP Building",
    color: "#ec4899",
  },
};
