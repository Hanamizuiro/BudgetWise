/**
 * Mapbox GL React Native Type Definitions
 * 
 * Since @rnmapbox/maps doesn't ship complete types,
 * this file provides type definitions for commonly used components.
 */

import type { Feature, Point as GeoJSONPoint, LineString, Position } from "geojson";
import type { ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";

// ============================================================================
// Camera Types
// ============================================================================

export interface CameraPadding {
  paddingTop?: number;
  paddingBottom?: number;
  paddingLeft?: number;
  paddingRight?: number;
}

export interface CameraBounds {
  ne: Position;
  sw: Position;
  paddingTop?: number;
  paddingBottom?: number;
  paddingLeft?: number;
  paddingRight?: number;
}

export interface CameraStop {
  centerCoordinate?: Position;
  zoom?: number;
  pitch?: number;
  heading?: number;
  bounds?: CameraBounds;
  animationDuration?: number;
  animationMode?: "flyTo" | "easeTo" | "linearTo" | "moveTo";
  padding?: CameraPadding;
}

export interface CameraRef {
  setCamera: (config: CameraStop) => void;
  fitBounds: (
    ne: Position,
    sw: Position,
    paddingConfig?: number | [number, number, number, number],
    animationDuration?: number
  ) => void;
  flyTo: (centerCoordinate: Position, animationDuration?: number) => void;
  moveTo: (centerCoordinate: Position, animationDuration?: number) => void;
  zoomTo: (zoom: number, animationDuration?: number) => void;
}

export interface CameraProps {
  centerCoordinate?: Position;
  zoomLevel?: number;
  pitch?: number;
  heading?: number;
  bounds?: CameraBounds;
  animationDuration?: number;
  animationMode?: "flyTo" | "easeTo" | "linearTo" | "moveTo";
  padding?: CameraPadding;
  defaultSettings?: CameraStop;
  minZoomLevel?: number;
  maxZoomLevel?: number;
  followUserLocation?: boolean;
  followUserMode?: "normal" | "compass" | "course";
  followZoomLevel?: number;
  followPitch?: number;
  followHeading?: number;
  followPadding?: CameraPadding;
  ref?: React.RefObject<CameraRef>;
}

// ============================================================================
// Map View Types
// ============================================================================

export interface RegionPayload {
  properties: {
    zoomLevel: number;
    heading: number;
    pitch: number;
    isUserInteraction: boolean;
    visibleBounds: [Position, Position];
    center: Position;
  };
  geometry: {
    type: "Point";
    coordinates: Position;
  };
}

export interface MapViewRef {
  getZoom: () => Promise<number>;
  getCenter: () => Promise<Position>;
  getPointInView: (coordinate: Position) => Promise<[number, number]>;
  getCoordinateFromView: (point: [number, number]) => Promise<Position>;
  getVisibleBounds: () => Promise<[Position, Position]>;
  queryRenderedFeaturesAtPoint: (
    point: [number, number],
    filter?: unknown[],
    layerIds?: string[]
  ) => Promise<Feature[]>;
  queryRenderedFeaturesInRect: (
    bbox: [number, number, number, number],
    filter?: unknown[],
    layerIds?: string[]
  ) => Promise<Feature[]>;
  takeSnap: (writeToDisk?: boolean) => Promise<string>;
  setSourceVisibility: (visible: boolean, sourceId: string, sourceLayerId?: string) => void;
}

export interface MapViewProps {
  style?: StyleProp<ViewStyle>;
  styleURL?: string;
  localizeLabels?: boolean;
  zoomEnabled?: boolean;
  scrollEnabled?: boolean;
  pitchEnabled?: boolean;
  rotateEnabled?: boolean;
  attributionEnabled?: boolean;
  attributionPosition?: { top?: number; left?: number; bottom?: number; right?: number };
  logoEnabled?: boolean;
  logoPosition?: { top?: number; left?: number; bottom?: number; right?: number };
  compassEnabled?: boolean;
  compassFadeWhenNorth?: boolean;
  compassPosition?: { top?: number; left?: number; bottom?: number; right?: number };
  scaleBarEnabled?: boolean;
  scaleBarPosition?: { top?: number; left?: number; bottom?: number; right?: number };
  surfaceView?: boolean;
  regionWillChangeDebounceTime?: number;
  regionDidChangeDebounceTime?: number;
  onPress?: (feature: Feature<GeoJSONPoint>) => void;
  onLongPress?: (feature: Feature<GeoJSONPoint>) => void;
  onRegionWillChange?: (region: RegionPayload) => void;
  onRegionIsChanging?: (region: RegionPayload) => void;
  onRegionDidChange?: (region: RegionPayload) => void;
  onWillStartLoadingMap?: () => void;
  onDidFinishLoadingMap?: () => void;
  onDidFailLoadingMap?: () => void;
  onWillStartRenderingFrame?: () => void;
  onDidFinishRenderingFrame?: () => void;
  onWillStartRenderingMap?: () => void;
  onDidFinishRenderingMap?: () => void;
  onDidFinishLoadingStyle?: () => void;
  onUserLocationUpdate?: (location: MapboxLocation) => void;
  children?: ReactNode;
  ref?: React.RefObject<MapViewRef>;
}

// ============================================================================
// User Location Types
// ============================================================================

export interface MapboxLocation {
  coords: {
    latitude: number;
    longitude: number;
    altitude: number | null;
    accuracy: number;
    heading: number | null;
    speed: number | null;
  };
  timestamp: number;
}

export interface UserLocationProps {
  visible?: boolean;
  animated?: boolean;
  showsUserHeadingIndicator?: boolean;
  minDisplacement?: number;
  renderMode?: "normal" | "compass" | "course";
  androidRenderMode?: "normal" | "compass" | "gps";
  onUpdate?: (location: MapboxLocation) => void;
  onPress?: () => void;
  children?: ReactNode;
}

// ============================================================================
// Marker / Point Annotation Types
// ============================================================================

export interface PointAnnotationRef {
  refresh: () => void;
}

export interface PointAnnotationProps {
  id: string;
  coordinate: Position;
  anchor?: { x: number; y: number };
  draggable?: boolean;
  onSelected?: () => void;
  onDeselected?: () => void;
  onDragStart?: () => void;
  onDrag?: (payload: { geometry: { coordinates: Position } }) => void;
  onDragEnd?: (payload: { geometry: { coordinates: Position } }) => void;
  children?: ReactNode;
  ref?: React.RefObject<PointAnnotationRef>;
}

export interface MarkerViewProps {
  coordinate: Position;
  anchor?: { x: number; y: number };
  allowOverlap?: boolean;
  allowOverlapWithPuck?: boolean;
  isSelected?: boolean;
  children?: ReactNode;
}

export interface CalloutProps {
  title?: string;
  style?: StyleProp<ViewStyle>;
  containerStyle?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  tipStyle?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<ViewStyle>;
  children?: ReactNode;
}

// ============================================================================
// Shape Source Types
// ============================================================================

export interface ShapeSourceProps {
  id: string;
  url?: string;
  shape?: Feature | Feature[] | LineString | GeoJSONPoint | { type: "FeatureCollection"; features: Feature[] };
  cluster?: boolean;
  clusterRadius?: number;
  clusterMaxZoomLevel?: number;
  clusterProperties?: Record<string, unknown>;
  maxZoomLevel?: number;
  buffer?: number;
  tolerance?: number;
  lineMetrics?: boolean;
  onPress?: (event: OnPressEvent) => void;
  hitbox?: { width: number; height: number };
  children?: ReactNode;
}

export interface OnPressEvent {
  features: Feature[];
  coordinates: Position;
  point: { x: number; y: number };
}

// ============================================================================
// Symbol Layer Types
// ============================================================================

export interface SymbolLayerStyle {
  // Icon properties
  iconImage?: string | unknown[];
  iconSize?: number | unknown[];
  iconColor?: string | unknown[];
  iconHaloColor?: string;
  iconHaloWidth?: number;
  iconHaloBlur?: number;
  iconOpacity?: number | unknown[];
  iconRotate?: number | unknown[];
  iconOffset?: [number, number] | unknown[];
  iconAnchor?: "center" | "left" | "right" | "top" | "bottom" | "top-left" | "top-right" | "bottom-left" | "bottom-right";
  iconAllowOverlap?: boolean;
  iconIgnorePlacement?: boolean;
  iconPadding?: number;
  iconPitchAlignment?: "map" | "viewport" | "auto";
  iconRotationAlignment?: "map" | "viewport" | "auto";
  iconTextFit?: "none" | "width" | "height" | "both";
  iconTextFitPadding?: [number, number, number, number];
  
  // Text properties
  textField?: string | unknown[];
  textFont?: string[];
  textSize?: number | unknown[];
  textColor?: string | unknown[];
  textHaloColor?: string;
  textHaloWidth?: number;
  textHaloBlur?: number;
  textOpacity?: number | unknown[];
  textRotate?: number | unknown[];
  textOffset?: [number, number] | unknown[];
  textAnchor?: "center" | "left" | "right" | "top" | "bottom" | "top-left" | "top-right" | "bottom-left" | "bottom-right";
  textAllowOverlap?: boolean;
  textIgnorePlacement?: boolean;
  textJustify?: "auto" | "left" | "center" | "right";
  textMaxWidth?: number;
  textLetterSpacing?: number;
  textLineHeight?: number;
  textMaxAngle?: number;
  textPadding?: number;
  textPitchAlignment?: "map" | "viewport" | "auto";
  textRotationAlignment?: "map" | "viewport" | "auto";
  textTransform?: "none" | "uppercase" | "lowercase";
  textWritingMode?: ("horizontal" | "vertical")[];
  textVariableAnchor?: string[];
  
  // Layout properties
  symbolPlacement?: "point" | "line" | "line-center";
  symbolSpacing?: number;
  symbolAvoidEdges?: boolean;
  symbolSortKey?: number | unknown[];
  symbolZOrder?: "auto" | "viewport-y" | "source";
  
  // Visibility
  visibility?: "visible" | "none";
}

export interface SymbolLayerProps {
  id: string;
  sourceID?: string;
  sourceLayerID?: string;
  aboveLayerID?: string;
  belowLayerID?: string;
  layerIndex?: number;
  filter?: unknown[];
  minZoomLevel?: number;
  maxZoomLevel?: number;
  style?: SymbolLayerStyle;
}

// ============================================================================
// Line Layer Types
// ============================================================================

export interface LineLayerStyle {
  lineColor?: string | unknown[];
  lineWidth?: number | unknown[];
  lineOpacity?: number | unknown[];
  lineGapWidth?: number | unknown[];
  lineOffset?: number | unknown[];
  lineBlur?: number | unknown[];
  lineCap?: "butt" | "round" | "square";
  lineJoin?: "bevel" | "round" | "miter";
  lineMiterLimit?: number;
  lineRoundLimit?: number;
  lineDasharray?: number[];
  linePattern?: string;
  lineGradient?: unknown[];
  lineTrimOffset?: [number, number];
  visibility?: "visible" | "none";
}

export interface LineLayerProps {
  id: string;
  sourceID?: string;
  sourceLayerID?: string;
  aboveLayerID?: string;
  belowLayerID?: string;
  layerIndex?: number;
  filter?: unknown[];
  minZoomLevel?: number;
  maxZoomLevel?: number;
  style?: LineLayerStyle;
}

// ============================================================================
// Circle Layer Types
// ============================================================================

export interface CircleLayerStyle {
  circleRadius?: number | unknown[];
  circleColor?: string | unknown[];
  circleBlur?: number | unknown[];
  circleOpacity?: number | unknown[];
  circleTranslate?: [number, number];
  circleTranslateAnchor?: "map" | "viewport";
  circlePitchScale?: "map" | "viewport";
  circlePitchAlignment?: "map" | "viewport";
  circleStrokeWidth?: number | unknown[];
  circleStrokeColor?: string | unknown[];
  circleStrokeOpacity?: number | unknown[];
  circleSortKey?: number | unknown[];
  visibility?: "visible" | "none";
}

export interface CircleLayerProps {
  id: string;
  sourceID?: string;
  sourceLayerID?: string;
  aboveLayerID?: string;
  belowLayerID?: string;
  layerIndex?: number;
  filter?: unknown[];
  minZoomLevel?: number;
  maxZoomLevel?: number;
  style?: CircleLayerStyle;
}

// ============================================================================
// Fill Layer Types
// ============================================================================

export interface FillLayerStyle {
  fillColor?: string | unknown[];
  fillOpacity?: number | unknown[];
  fillOutlineColor?: string | unknown[];
  fillPattern?: string;
  fillAntialias?: boolean;
  fillTranslate?: [number, number];
  fillTranslateAnchor?: "map" | "viewport";
  visibility?: "visible" | "none";
}

export interface FillLayerProps {
  id: string;
  sourceID?: string;
  sourceLayerID?: string;
  aboveLayerID?: string;
  belowLayerID?: string;
  layerIndex?: number;
  filter?: unknown[];
  minZoomLevel?: number;
  maxZoomLevel?: number;
  style?: FillLayerStyle;
}

// ============================================================================
// Images / Icons
// ============================================================================

export interface ImagesProps {
  images?: Record<string, string | number>; // name -> require() or URL
  nativeAssetImages?: string[];
  onImageMissing?: (imageKey: string) => void;
  children?: ReactNode;
}

// ============================================================================
// Offline Types
// ============================================================================

export interface OfflinePackProgress {
  name: string;
  state: "inactive" | "active" | "complete" | "unknown";
  percentage: number;
  completedResourceCount: number;
  completedResourceSize: number;
  completedTileCount: number;
  completedTileSize: number;
  requiredResourceCount: number;
}

export interface OfflinePackBounds {
  ne: Position;
  sw: Position;
}

export interface OfflineCreatePackOptions {
  name: string;
  styleURL: string;
  bounds: [Position, Position];
  minZoom: number;
  maxZoom: number;
  metadata?: Record<string, unknown>;
}

// ============================================================================
// Directions / Route Types
// ============================================================================

export interface RouteProfile {
  id: "mapbox/driving" | "mapbox/driving-traffic" | "mapbox/walking" | "mapbox/cycling";
  name: string;
}

export interface DirectionsWaypoint {
  coordinates: Position;
  name?: string;
}

export interface DirectionsRoute {
  geometry: LineString;
  legs: DirectionsLeg[];
  distance: number;
  duration: number;
  weight: number;
  weight_name: string;
}

export interface DirectionsLeg {
  steps: DirectionsStep[];
  distance: number;
  duration: number;
  summary: string;
}

export interface DirectionsStep {
  geometry: LineString;
  maneuver: DirectionsManeuver;
  distance: number;
  duration: number;
  name: string;
  mode: string;
  driving_side: "left" | "right";
  weight: number;
  intersections: DirectionsIntersection[];
}

export interface DirectionsManeuver {
  type: string;
  instruction: string;
  modifier?: string;
  bearing_before: number;
  bearing_after: number;
  location: Position;
}

export interface DirectionsIntersection {
  location: Position;
  bearings: number[];
  entry: boolean[];
  in?: number;
  out?: number;
  lanes?: DirectionsLane[];
}

export interface DirectionsLane {
  valid: boolean;
  indications: string[];
}

// ============================================================================
// Export All
// ============================================================================

export type {
    Feature, GeoJSONPoint, LineString, Position
};

