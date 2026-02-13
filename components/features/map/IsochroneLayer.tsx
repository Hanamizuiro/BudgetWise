import { logger } from "@/utils/logger";
import React, { useEffect } from "react";

interface IsochroneLayerProps {
  userLocation: {
    latitude: number;
    longitude: number;
  };
  visible?: boolean;
  minutes: number[];
  profile: "walking" | "cycling" | "driving";
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ShapeSource: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  FillLayer: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  LineLayer: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onLoad?: (data: any) => void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onError?: (error: any) => void;
}

const IsochroneLayer: React.FC<IsochroneLayerProps> = ({
  userLocation,
  visible = true,
  minutes,
  profile,
  ShapeSource,
  FillLayer,
  LineLayer,
  onLoad,
  onError,
}) => {
  // Placeholder for Isochrone logic
  // Typically this would fetch isochrone polygons from Mapbox API or similar service
  
  useEffect(() => {
    if (visible) {
        // Mock loading for now to prevent errors
         logger.log("[IsochroneLayer] Mocking load for", profile, minutes);
         if (onLoad) {
             onLoad({ features: [] });
         }
    }
  }, [visible, userLocation, minutes, profile, onLoad]);

  if (!visible) return null;

  return (
    <>
      {/* 
        This is a placeholder structure. 
        Real implementation would fetch GeoJSON and render it using ShapeSource 
      */}
      <ShapeSource id="isochroneSource" shape={{ type: "FeatureCollection", features: [] }}>
         <FillLayer id="isochroneFill" style={{ fillColor: "rgba(0, 0, 255, 0.2)" }} />
         <LineLayer id="isochroneLine" style={{ lineColor: "blue", lineWidth: 2 }} />
      </ShapeSource>
    </>
  );
};

export default IsochroneLayer;
