/**
 * A* Pathfinding Service
 *
 * Implements the A* (A-star) shortest path algorithm for efficient routing.
 * Used for offline navigation and custom campus pathfinding.
 *
 * A* is optimal and complete - it will find the shortest path if one exists.
 * It uses a heuristic (haversine distance) to guide the search towards the goal.
 */

import { logger } from "@/utils/logger";
import { LOCATION } from "@/constants/config";
import { getDistance } from "geolib";

// ============================================================================
// Types
// ============================================================================

export interface Coordinate {
  latitude: number;
  longitude: number;
}

export interface GraphNode {
  id: string;
  coordinate: Coordinate;
  /** Connected node IDs with their edge weights (distances in meters) */
  neighbors: Map<string, number>;
}

export interface PathResult {
  success: boolean;
  path: Coordinate[];
  totalDistance: number; // meters
  nodeIds: string[];
  error?: string;
}

interface AStarNode {
  id: string;
  coordinate: Coordinate;
  /** Cost from start to this node */
  gCost: number;
  /** Heuristic cost from this node to goal */
  hCost: number;
  /** Total cost (gCost + hCost) */
  fCost: number;
  /** Parent node for path reconstruction */
  parent: AStarNode | null;
}

const MAX_GRAPH_SNAP_DISTANCE_METERS = 1200;

// ============================================================================
// Graph Builder
// ============================================================================

/**
 * PathfindingGraph - Manages nodes and edges for A* pathfinding
 */
export class PathfindingGraph {
  private nodes: Map<string, GraphNode> = new Map();

  /**
   * Add a node to the graph
   */
  addNode(id: string, coordinate: Coordinate): void {
    if (!this.nodes.has(id)) {
      this.nodes.set(id, {
        id,
        coordinate,
        neighbors: new Map(),
      });
    }
  }

  /**
   * Add a bidirectional edge between two nodes
   * @param nodeId1 First node ID
   * @param nodeId2 Second node ID
   * @param weight Optional weight (auto-calculated from coordinates if not provided)
   */
  addEdge(nodeId1: string, nodeId2: string, weight?: number): void {
    const node1 = this.nodes.get(nodeId1);
    const node2 = this.nodes.get(nodeId2);

    if (!node1 || !node2) {
      logger.warn("[A*] Cannot add edge - node not found:", {
        nodeId1,
        nodeId2,
      });
      return;
    }

    // Calculate weight as distance if not provided
    const edgeWeight =
      weight ?? this.calculateDistance(node1.coordinate, node2.coordinate);

    // Bidirectional edge
    node1.neighbors.set(nodeId2, edgeWeight);
    node2.neighbors.set(nodeId1, edgeWeight);
  }

  /**
   * Add a one-way edge from node1 to node2
   */
  addDirectedEdge(fromId: string, toId: string, weight?: number): void {
    const fromNode = this.nodes.get(fromId);
    const toNode = this.nodes.get(toId);

    if (!fromNode || !toNode) {
      logger.warn("[A*] Cannot add directed edge - node not found");
      return;
    }

    const edgeWeight =
      weight ?? this.calculateDistance(fromNode.coordinate, toNode.coordinate);
    fromNode.neighbors.set(toId, edgeWeight);
  }

  /**
   * Get a node by ID
   */
  getNode(id: string): GraphNode | undefined {
    return this.nodes.get(id);
  }

  /**
   * Get all nodes
   */
  getAllNodes(): GraphNode[] {
    return Array.from(this.nodes.values());
  }

  /**
   * Find the nearest node to a given coordinate
   */
  findNearestNode(coordinate: Coordinate): GraphNode | null {
    let nearestNode: GraphNode | null = null;
    let minDistance = Infinity;

    for (const node of this.nodes.values()) {
      const distance = this.calculateDistance(coordinate, node.coordinate);
      if (distance < minDistance) {
        minDistance = distance;
        nearestNode = node;
      }
    }

    return nearestNode;
  }

  /**
   * Calculate haversine distance between two coordinates
   */
  private calculateDistance(coord1: Coordinate, coord2: Coordinate): number {
    return getDistance(
      { latitude: coord1.latitude, longitude: coord1.longitude },
      { latitude: coord2.latitude, longitude: coord2.longitude },
      0.01, // precision in meters
    );
  }

  /**
   * Get the number of nodes in the graph
   */
  get size(): number {
    return this.nodes.size;
  }

  /**
   * Clear the graph
   */
  clear(): void {
    this.nodes.clear();
  }

  /**
   * Export graph to JSON for persistence
   */
  toJSON(): object {
    const nodesArray: Array<{
      id: string;
      coordinate: Coordinate;
      neighbors: Array<{ id: string; weight: number }>;
    }> = [];

    for (const node of this.nodes.values()) {
      nodesArray.push({
        id: node.id,
        coordinate: node.coordinate,
        neighbors: Array.from(node.neighbors.entries()).map(([id, weight]) => ({
          id,
          weight,
        })),
      });
    }

    return { nodes: nodesArray };
  }

  /**
   * Import graph from JSON
   */
  static fromJSON(json: {
    nodes: Array<{
      id: string;
      coordinate: Coordinate;
      neighbors: Array<{ id: string; weight: number }>;
    }>;
  }): PathfindingGraph {
    const graph = new PathfindingGraph();

    // First pass: add all nodes
    for (const nodeData of json.nodes) {
      graph.addNode(nodeData.id, nodeData.coordinate);
    }

    // Second pass: add edges
    for (const nodeData of json.nodes) {
      const node = graph.nodes.get(nodeData.id);
      if (node) {
        for (const neighbor of nodeData.neighbors) {
          node.neighbors.set(neighbor.id, neighbor.weight);
        }
      }
    }

    return graph;
  }
}

// ============================================================================
// A* Algorithm Implementation
// ============================================================================

/**
 * Priority Queue implementation for A* (min-heap based on fCost)
 */
class PriorityQueue {
  private heap: AStarNode[] = [];

  enqueue(node: AStarNode): void {
    this.heap.push(node);
    this.bubbleUp(this.heap.length - 1);
  }

  dequeue(): AStarNode | undefined {
    if (this.heap.length === 0) return undefined;

    const min = this.heap[0];
    const last = this.heap.pop();

    if (this.heap.length > 0 && last) {
      this.heap[0] = last;
      this.bubbleDown(0);
    }

    return min;
  }

  isEmpty(): boolean {
    return this.heap.length === 0;
  }

  private bubbleUp(index: number): void {
    while (index > 0) {
      const parentIndex = Math.floor((index - 1) / 2);
      if (this.heap[parentIndex].fCost <= this.heap[index].fCost) break;

      [this.heap[parentIndex], this.heap[index]] = [
        this.heap[index],
        this.heap[parentIndex],
      ];
      index = parentIndex;
    }
  }

  private bubbleDown(index: number): void {
    const length = this.heap.length;

    while (true) {
      const leftChild = 2 * index + 1;
      const rightChild = 2 * index + 2;
      let smallest = index;

      if (
        leftChild < length &&
        this.heap[leftChild].fCost < this.heap[smallest].fCost
      ) {
        smallest = leftChild;
      }

      if (
        rightChild < length &&
        this.heap[rightChild].fCost < this.heap[smallest].fCost
      ) {
        smallest = rightChild;
      }

      if (smallest === index) break;

      [this.heap[index], this.heap[smallest]] = [
        this.heap[smallest],
        this.heap[index],
      ];
      index = smallest;
    }
  }

  /** Update a node's priority if it's already in the queue */
  updatePriority(nodeId: string, newNode: AStarNode): boolean {
    const index = this.heap.findIndex((n) => n.id === nodeId);
    if (index === -1) return false;

    const oldFCost = this.heap[index].fCost;
    this.heap[index] = newNode;

    if (newNode.fCost < oldFCost) {
      this.bubbleUp(index);
    } else {
      this.bubbleDown(index);
    }

    return true;
  }

  contains(nodeId: string): boolean {
    return this.heap.some((n) => n.id === nodeId);
  }
}

/**
 * Calculate heuristic distance (haversine) between two coordinates
 * This is the "straight line" distance estimate for A*
 */
function heuristic(from: Coordinate, to: Coordinate): number {
  return getDistance(
    { latitude: from.latitude, longitude: from.longitude },
    { latitude: to.latitude, longitude: to.longitude },
    0.01,
  );
}

/**
 * A* Pathfinding Algorithm
 *
 * Finds the shortest path between two nodes in a graph.
 *
 * @param graph The pathfinding graph
 * @param startId Starting node ID
 * @param goalId Goal node ID
 * @returns PathResult with the path coordinates and total distance
 */
export function findPath(
  graph: PathfindingGraph,
  startId: string,
  goalId: string,
): PathResult {
  const startNode = graph.getNode(startId);
  const goalNode = graph.getNode(goalId);

  if (!startNode) {
    return {
      success: false,
      path: [],
      totalDistance: 0,
      nodeIds: [],
      error: `Start node not found: ${startId}`,
    };
  }

  if (!goalNode) {
    return {
      success: false,
      path: [],
      totalDistance: 0,
      nodeIds: [],
      error: `Goal node not found: ${goalId}`,
    };
  }

  logger.log("[A*] Starting pathfinding", {
    from: startId,
    to: goalId,
    graphSize: graph.size,
  });

  const startTime = Date.now();

  // Initialize data structures
  const openSet = new PriorityQueue();
  const closedSet = new Set<string>();
  const nodeMap = new Map<string, AStarNode>();

  // Create start node
  const startAStarNode: AStarNode = {
    id: startId,
    coordinate: startNode.coordinate,
    gCost: 0,
    hCost: heuristic(startNode.coordinate, goalNode.coordinate),
    fCost: 0,
    parent: null,
  };
  startAStarNode.fCost = startAStarNode.gCost + startAStarNode.hCost;

  openSet.enqueue(startAStarNode);
  nodeMap.set(startId, startAStarNode);

  let nodesExplored = 0;

  // Main A* loop
  while (!openSet.isEmpty()) {
    const current = openSet.dequeue()!;
    nodesExplored++;

    // Goal reached!
    if (current.id === goalId) {
      const path = reconstructPath(current);
      const elapsed = Date.now() - startTime;

      logger.log("[A*] Path found!", {
        pathLength: path.nodeIds.length,
        distance: `${path.totalDistance.toFixed(1)}m`,
        nodesExplored,
        timeMs: elapsed,
      });

      return {
        success: true,
        path: path.coordinates,
        totalDistance: path.totalDistance,
        nodeIds: path.nodeIds,
      };
    }

    closedSet.add(current.id);

    // Get the graph node for neighbor access
    const graphNode = graph.getNode(current.id);
    if (!graphNode) continue;

    // Explore neighbors
    for (const [neighborId, edgeWeight] of graphNode.neighbors) {
      // Skip if already evaluated
      if (closedSet.has(neighborId)) continue;

      const neighborGraphNode = graph.getNode(neighborId);
      if (!neighborGraphNode) continue;

      // Calculate tentative gCost
      const tentativeGCost = current.gCost + edgeWeight;

      // Get or create neighbor A* node
      let neighborAStarNode = nodeMap.get(neighborId);

      if (!neighborAStarNode) {
        // New node discovered
        neighborAStarNode = {
          id: neighborId,
          coordinate: neighborGraphNode.coordinate,
          gCost: Infinity,
          hCost: heuristic(neighborGraphNode.coordinate, goalNode.coordinate),
          fCost: Infinity,
          parent: null,
        };
        nodeMap.set(neighborId, neighborAStarNode);
      }

      // Is this a better path?
      if (tentativeGCost < neighborAStarNode.gCost) {
        // Update the neighbor
        neighborAStarNode.parent = current;
        neighborAStarNode.gCost = tentativeGCost;
        neighborAStarNode.fCost = tentativeGCost + neighborAStarNode.hCost;

        // Add to open set if not already there
        if (!openSet.contains(neighborId)) {
          openSet.enqueue(neighborAStarNode);
        } else {
          // Update priority in the queue
          openSet.updatePriority(neighborId, neighborAStarNode);
        }
      }
    }
  }

  // No path found
  const elapsed = Date.now() - startTime;
  logger.warn("[A*] No path found", {
    from: startId,
    to: goalId,
    nodesExplored,
    timeMs: elapsed,
  });

  return {
    success: false,
    path: [],
    totalDistance: 0,
    nodeIds: [],
    error: "No path exists between the specified nodes",
  };
}

/**
 * Reconstruct the path from goal to start by following parent pointers
 */
function reconstructPath(goalNode: AStarNode): {
  coordinates: Coordinate[];
  nodeIds: string[];
  totalDistance: number;
} {
  const coordinates: Coordinate[] = [];
  const nodeIds: string[] = [];
  let current: AStarNode | null = goalNode;

  while (current !== null) {
    coordinates.unshift(current.coordinate);
    nodeIds.unshift(current.id);
    current = current.parent;
  }

  return {
    coordinates,
    nodeIds,
    totalDistance: goalNode.gCost,
  };
}

/**
 * Find path between two arbitrary coordinates
 * Snaps to nearest graph nodes and finds path
 */
export function findPathBetweenCoordinates(
  graph: PathfindingGraph,
  start: Coordinate,
  goal: Coordinate,
): PathResult {
  // Find nearest nodes to start and goal
  const startNode = graph.findNearestNode(start);
  const goalNode = graph.findNearestNode(goal);

  if (!startNode) {
    return {
      success: false,
      path: [],
      totalDistance: 0,
      nodeIds: [],
      error: "Could not find a nearby path node for start location",
    };
  }

  if (!goalNode) {
    return {
      success: false,
      path: [],
      totalDistance: 0,
      nodeIds: [],
      error: "Could not find a nearby path node for goal location",
    };
  }

  const startSnapDistance = heuristic(start, startNode.coordinate);
  const goalSnapDistance = heuristic(goal, goalNode.coordinate);
  if (
    startSnapDistance > MAX_GRAPH_SNAP_DISTANCE_METERS ||
    goalSnapDistance > MAX_GRAPH_SNAP_DISTANCE_METERS
  ) {
    return {
      success: false,
      path: [],
      totalDistance: 0,
      nodeIds: [],
      error:
        "Offline route graph does not cover this location yet. Please use live directions.",
    };
  }

  // Find path using A*
  const result = findPath(graph, startNode.id, goalNode.id);

  if (!result.success) {
    return result;
  }

  // Add the actual start and goal coordinates to the path
  const fullPath: Coordinate[] = [start, ...result.path, goal];

  // Recalculate total distance including start/end segments
  const startToFirstNode = heuristic(start, result.path[0]);
  const lastNodeToGoal = heuristic(result.path[result.path.length - 1], goal);
  const totalDistance =
    result.totalDistance + startToFirstNode + lastNodeToGoal;

  return {
    success: true,
    path: fullPath,
    totalDistance,
    nodeIds: result.nodeIds,
  };
}

// ============================================================================
// Campus Graph Builder (BSU Campus)
// ============================================================================

/**
 * Build a predefined campus graph with walkways and paths
 * This can be extended with actual campus path data
 */
export function buildCampusGraph(): PathfindingGraph {
  const graph = new PathfindingGraph();

  const legacyCenter = { lat: 16.4028, lng: 120.5965 };
  const targetCenter = {
    lat: LOCATION.BSU_COORDINATES.latitude,
    lng: LOCATION.BSU_COORDINATES.longitude,
  };
  const translateToTargetCampus = (lat: number, lng: number) => ({
    lat: targetCenter.lat + (lat - legacyCenter.lat),
    lng: targetCenter.lng + (lng - legacyCenter.lng),
  });

  // BSU Campus key locations (these would be expanded with real data)
  // Main areas and intersections
  const campusNodes: Array<{ id: string; lat: number; lng: number }> = [
    // Main entrance area
    { id: "main_entrance", lat: 16.4023, lng: 120.596 },
    { id: "main_gate", lat: 16.402, lng: 120.5958 },

    // Central area
    { id: "central_plaza", lat: 16.4028, lng: 120.5965 },
    { id: "admin_building", lat: 16.4032, lng: 120.5968 },

    // Academic buildings area
    { id: "college_arts", lat: 16.4035, lng: 120.5962 },
    { id: "college_science", lat: 16.4038, lng: 120.597 },
    { id: "library", lat: 16.403, lng: 120.5975 },

    // Food/commercial area
    { id: "canteen_main", lat: 16.4025, lng: 120.5972 },
    { id: "food_court", lat: 16.4022, lng: 120.5968 },
    { id: "coop_store", lat: 16.4027, lng: 120.5958 },

    // Pathway intersections
    { id: "intersection_a", lat: 16.4026, lng: 120.5963 },
    { id: "intersection_b", lat: 16.403, lng: 120.597 },
    { id: "intersection_c", lat: 16.4033, lng: 120.5965 },

    // Sports/recreation area
    { id: "gym", lat: 16.404, lng: 120.596 },
    { id: "sports_field", lat: 16.4042, lng: 120.5968 },

    // Parking areas
    { id: "parking_main", lat: 16.4018, lng: 120.5962 },
    { id: "parking_faculty", lat: 16.4035, lng: 120.5955 },
  ];

  // Add all nodes
  for (const node of campusNodes) {
    const translatedNode = translateToTargetCampus(node.lat, node.lng);
    graph.addNode(node.id, {
      latitude: translatedNode.lat,
      longitude: translatedNode.lng,
    });
  }

  // Define walkway connections (edges)
  const connections: Array<[string, string]> = [
    // Main entrance paths
    ["main_gate", "main_entrance"],
    ["main_entrance", "intersection_a"],
    ["main_entrance", "parking_main"],

    // Central plaza connections
    ["intersection_a", "central_plaza"],
    ["intersection_a", "food_court"],
    ["intersection_a", "coop_store"],
    ["central_plaza", "intersection_b"],
    ["central_plaza", "intersection_c"],

    // Academic building paths
    ["intersection_c", "admin_building"],
    ["intersection_c", "college_arts"],
    ["admin_building", "college_science"],
    ["intersection_b", "library"],
    ["college_science", "library"],

    // Food area paths
    ["food_court", "canteen_main"],
    ["canteen_main", "intersection_b"],
    ["intersection_b", "central_plaza"],

    // Sports area paths
    ["college_arts", "gym"],
    ["gym", "sports_field"],
    ["college_science", "sports_field"],
    ["parking_faculty", "gym"],

    // Additional connections for better coverage
    ["intersection_c", "parking_faculty"],
    ["college_arts", "parking_faculty"],
  ];

  // Add all edges (bidirectional by default)
  for (const [from, to] of connections) {
    graph.addEdge(from, to);
  }

  logger.log("[A*] Campus graph built", {
    nodes: graph.size,
    edges: connections.length,
  });

  return graph;
}

/**
 * Convert A* path result to GeoJSON LineString for map display
 */
export function pathToGeoJSON(
  path: Coordinate[],
): GeoJSON.Feature<GeoJSON.LineString> {
  return {
    type: "Feature",
    properties: {},
    geometry: {
      type: "LineString",
      coordinates: path.map((coord) => [coord.longitude, coord.latitude]),
    },
  };
}
