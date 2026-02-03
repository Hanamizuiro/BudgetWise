/**
 * useAStarPathfinding Hook
 *
 * Provides A* pathfinding capabilities for the map component.
 * Manages the campus graph and provides path calculation functions.
 */

import {
    buildCampusGraph,
    Coordinate,
    findPathBetweenCoordinates,
    PathfindingGraph,
    PathResult,
    pathToGeoJSON,
} from "@/services/astarPathfinding";
import { logger } from "@/utils/logger";
import { useCallback, useEffect, useRef, useState } from "react";

interface UseAStarPathfindingResult {
  /** Whether the graph is loaded and ready */
  isReady: boolean;
  /** Calculate path between two coordinates */
  calculatePath: (start: Coordinate, end: Coordinate) => PathResult;
  /** Get path as GeoJSON for map display */
  getPathGeoJSON: (
    start: Coordinate,
    end: Coordinate,
  ) => GeoJSON.Feature<GeoJSON.LineString> | null;
  /** Current calculated path */
  currentPath: PathResult | null;
  /** The pathfinding graph instance */
  graph: PathfindingGraph | null;
  /** Number of nodes in the graph */
  graphSize: number;
}

/**
 * Hook for A* pathfinding on campus map
 */
export function useAStarPathfinding(): UseAStarPathfindingResult {
  const [isReady, setIsReady] = useState(false);
  const [currentPath, setCurrentPath] = useState<PathResult | null>(null);
  const [graphSize, setGraphSize] = useState(0);
  const graphRef = useRef<PathfindingGraph | null>(null);

  // Initialize the campus graph on mount
  useEffect(() => {
    logger.log("[useAStarPathfinding] Initializing campus graph...");

    try {
      const graph = buildCampusGraph();
      graphRef.current = graph;
      setGraphSize(graph.size);
      setIsReady(true);

      logger.log(
        "[useAStarPathfinding] Graph initialized with",
        graph.size,
        "nodes",
      );
    } catch (error) {
      logger.error("[useAStarPathfinding] Failed to initialize graph:", error);
    }
  }, []);

  /**
   * Calculate path between two coordinates using A*
   */
  const calculatePath = useCallback(
    (start: Coordinate, end: Coordinate): PathResult => {
      if (!graphRef.current) {
        return {
          success: false,
          path: [],
          totalDistance: 0,
          nodeIds: [],
          error: "Graph not initialized",
        };
      }

      logger.log("[useAStarPathfinding] Calculating path...", {
        start: `${start.latitude.toFixed(4)}, ${start.longitude.toFixed(4)}`,
        end: `${end.latitude.toFixed(4)}, ${end.longitude.toFixed(4)}`,
      });

      const result = findPathBetweenCoordinates(graphRef.current, start, end);
      setCurrentPath(result);

      return result;
    },
    [],
  );

  /**
   * Get path as GeoJSON LineString for map display
   */
  const getPathGeoJSON = useCallback(
    (
      start: Coordinate,
      end: Coordinate,
    ): GeoJSON.Feature<GeoJSON.LineString> | null => {
      const result = calculatePath(start, end);

      if (!result.success || result.path.length === 0) {
        return null;
      }

      return pathToGeoJSON(result.path);
    },
    [calculatePath],
  );

  return {
    isReady,
    calculatePath,
    getPathGeoJSON,
    currentPath,
    graph: graphRef.current,
    graphSize,
  };
}

export default useAStarPathfinding;
