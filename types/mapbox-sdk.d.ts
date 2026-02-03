/**
 * Type declarations for @mapbox/mapbox-sdk
 */

declare module "@mapbox/mapbox-sdk/services/directions" {
  import { MapiRequest } from "@mapbox/mapbox-sdk/lib/classes/mapi-client";

  interface DirectionsWaypoint {
    coordinates: [number, number];
    approach?: "unrestricted" | "curb";
    bearing?: [number, number];
    radius?: number | "unlimited";
    waypointName?: string;
  }

  interface DirectionsRequest {
    profile:
      | "mapbox/driving"
      | "mapbox/driving-traffic"
      | "mapbox/walking"
      | "mapbox/cycling";
    waypoints: DirectionsWaypoint[];
    alternatives?: boolean;
    annotations?: Array<"duration" | "distance" | "speed" | "congestion">;
    bannerInstructions?: boolean;
    continueStraight?: boolean;
    exclude?: string;
    geometries?: "geojson" | "polyline" | "polyline6";
    language?: string;
    overview?: "full" | "simplified" | false;
    roundaboutExits?: boolean;
    steps?: boolean;
    voiceInstructions?: boolean;
    voiceUnits?: "imperial" | "metric";
  }

  interface DirectionsManeuver {
    bearing_before: number;
    bearing_after: number;
    location: [number, number];
    modifier?: string;
    type: string;
    instruction: string;
  }

  interface DirectionsIntersection {
    location: [number, number];
    bearings: number[];
    classes?: string[];
    entry: boolean[];
    in?: number;
    out?: number;
    lanes?: Array<{
      valid: boolean;
      indications: string[];
    }>;
  }

  interface VoiceInstruction {
    distanceAlongGeometry: number;
    announcement: string;
    ssmlAnnouncement?: string;
  }

  interface BannerInstruction {
    distanceAlongGeometry: number;
    primary: {
      text: string;
      components: Array<{
        text: string;
        type?: string;
        abbr?: string;
        abbr_priority?: number;
      }>;
      type?: string;
      modifier?: string;
    };
    secondary?: {
      text: string;
      components: Array<{
        text: string;
        type?: string;
      }>;
      type?: string;
      modifier?: string;
    };
  }

  interface DirectionsStep {
    distance: number;
    duration: number;
    geometry: GeoJSON.LineString;
    name: string;
    maneuver: DirectionsManeuver;
    mode?: string;
    intersections?: DirectionsIntersection[];
    voiceInstructions?: VoiceInstruction[];
    bannerInstructions?: BannerInstruction[];
  }

  interface DirectionsLeg {
    distance: number;
    duration: number;
    steps: DirectionsStep[];
    summary: string;
    weight: number;
  }

  interface DirectionsRoute {
    distance: number;
    duration: number;
    geometry: GeoJSON.LineString | string;
    legs: DirectionsLeg[];
    weight: number;
    weight_name: string;
  }

  interface DirectionsResponse {
    code: string;
    routes: DirectionsRoute[];
    waypoints: Array<{
      name: string;
      location: [number, number];
      distance: number;
    }>;
    uuid?: string;
  }

  interface DirectionsService {
    getDirections(request: DirectionsRequest): MapiRequest<DirectionsResponse>;
  }

  export default function Directions(config: {
    accessToken: string;
  }): DirectionsService;
}

declare module "@mapbox/mapbox-sdk/lib/classes/mapi-client" {
  export interface MapiClient {
    accessToken: string;
  }

  export interface MapiRequest<T> {
    send(): Promise<{ body: T; statusCode: number }>;
    url(): string;
    eachPage(
      callback: (error: Error | null, response: { body: T }) => void,
    ): void;
  }
}

// ============================================================================
// Geocoding Service Types
// ============================================================================

declare module "@mapbox/mapbox-sdk/services/geocoding" {
  import { MapiRequest } from "@mapbox/mapbox-sdk/lib/classes/mapi-client";

  interface GeocodingContext {
    id: string;
    text: string;
    short_code?: string;
    wikidata?: string;
  }

  interface GeocodingFeature {
    id: string;
    type: "Feature";
    place_type: string[];
    relevance: number;
    properties: {
      accuracy?: string;
      address?: string;
      category?: string;
      maki?: string;
      landmark?: boolean;
      wikidata?: string;
      short_code?: string;
    };
    text: string;
    place_name: string;
    center: [number, number];
    geometry: {
      type: "Point";
      coordinates: [number, number];
    };
    context?: GeocodingContext[];
    bbox?: [number, number, number, number];
    address?: string;
  }

  interface GeocodingResponse {
    type: "FeatureCollection";
    query: string[] | [number, number];
    features: GeocodingFeature[];
    attribution: string;
  }

  interface ForwardGeocodingRequest {
    query: string;
    mode?: "mapbox.places" | "mapbox.places-permanent";
    countries?: string[];
    proximity?: { longitude: number; latitude: number };
    types?: string[];
    autocomplete?: boolean;
    bbox?: [number, number, number, number];
    limit?: number;
    language?: string[];
    fuzzyMatch?: boolean;
  }

  interface ReverseGeocodingRequest {
    query: [number, number];
    mode?: "mapbox.places" | "mapbox.places-permanent";
    countries?: string[];
    types?: string[];
    limit?: number;
    language?: string[];
    reverseMode?: "distance" | "score";
  }

  interface GeocodingService {
    forwardGeocode(
      request: ForwardGeocodingRequest,
    ): MapiRequest<GeocodingResponse>;
    reverseGeocode(
      request: ReverseGeocodingRequest,
    ): MapiRequest<GeocodingResponse>;
  }

  export default function Geocoding(config: {
    accessToken: string;
  }): GeocodingService;
}

// ============================================================================
// Isochrone Service Types
// ============================================================================

declare module "@mapbox/mapbox-sdk/services/isochrone" {
  import { MapiRequest } from "@mapbox/mapbox-sdk/lib/classes/mapi-client";

  interface IsochroneFeature {
    type: "Feature";
    properties: {
      contour: number;
      color: string;
      opacity: number;
      fill: string;
      "fill-opacity": number;
      metric: "time" | "distance";
    };
    geometry: {
      type: "Polygon" | "LineString";
      coordinates: number[][][] | number[][];
    };
  }

  interface IsochroneResponse {
    type: "FeatureCollection";
    features: IsochroneFeature[];
  }

  interface IsochroneRequest {
    profile: "mapbox/driving" | "mapbox/walking" | "mapbox/cycling";
    coordinates: [number, number];
    contours_minutes?: number[];
    contours_meters?: number[];
    polygons?: boolean;
    denoise?: number;
    generalize?: number;
  }

  interface IsochroneService {
    getContours(request: IsochroneRequest): MapiRequest<IsochroneResponse>;
  }

  export default function Isochrone(config: {
    accessToken: string;
  }): IsochroneService;
}

// ============================================================================
// Static Maps Service Types
// ============================================================================

declare module "@mapbox/mapbox-sdk/services/static" {
  import { MapiRequest } from "@mapbox/mapbox-sdk/lib/classes/mapi-client";

  interface StaticMapMarker {
    coordinates: [number, number];
    color?: string;
    size?: "small" | "large";
    label?: string;
  }

  interface StaticMapOverlay {
    path?: {
      coordinates: [number, number][];
      strokeWidth?: number;
      strokeColor?: string;
      strokeOpacity?: number;
    };
    marker?: StaticMapMarker;
    geoJson?: GeoJSON.FeatureCollection;
  }

  interface StaticMapRequest {
    ownerId: string;
    styleId: string;
    width: number;
    height: number;
    position:
      | "auto"
      | {
          coordinates: [number, number];
          zoom: number;
          bearing?: number;
          pitch?: number;
        };
    overlays?: StaticMapOverlay[];
    highRes?: boolean;
    padding?: string;
    attribution?: boolean;
    logo?: boolean;
  }

  interface StaticMapService {
    getStaticImage(request: StaticMapRequest): MapiRequest<ArrayBuffer>;
  }

  export default function Static(config: {
    accessToken: string;
  }): StaticMapService;
}
