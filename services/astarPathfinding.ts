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

const MAX_GRAPH_SNAP_DISTANCE_METERS = 500;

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
    const nodesArray: {
      id: string;
      coordinate: Coordinate;
      neighbors: { id: string; weight: number }[];
    }[] = [];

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
    nodes: {
      id: string;
      coordinate: Coordinate;
      neighbors: { id: string; weight: number }[];
    }[];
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
// Road Network Helpers
// ============================================================================

interface RoadWaypoint {
  lat: number;
  lng: number;
}

interface RoadSegment {
  id: string;
  waypoints: RoadWaypoint[];
}

/** Haversine distance in metres between two lat/lng pairs */
function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6_371_000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Interpolate along a polyline so that consecutive nodes are at most
 * `spacingMeters` apart.  Returns the densified list of points.
 */
function interpolateRoad(
  waypoints: RoadWaypoint[],
  spacingMeters: number,
): RoadWaypoint[] {
  if (waypoints.length < 2) return [...waypoints];

  const result: RoadWaypoint[] = [waypoints[0]];

  for (let i = 0; i < waypoints.length - 1; i++) {
    const from = waypoints[i];
    const to = waypoints[i + 1];
    const dist = haversineMeters(from.lat, from.lng, to.lat, to.lng);
    const segments = Math.max(1, Math.round(dist / spacingMeters));

    for (let j = 1; j <= segments; j++) {
      const t = j / segments;
      result.push({
        lat: from.lat + (to.lat - from.lat) * t,
        lng: from.lng + (to.lng - from.lng) * t,
      });
    }
  }

  return result;
}

/** Node spacing for the graph (metres) — smaller = denser & more accurate */
const ROAD_NODE_SPACING = 12;
/** Two nodes from different roads closer than this are merged into an intersection */
const INTERSECTION_MERGE_DISTANCE = 18;

// ============================================================================
// Campus Graph Builder (BSU Malolos Main Campus)
// ============================================================================

/*
 * Road network data for Bulacan State University – Malolos Main Campus.
 *
 * Campus centre ≈ 14.8578 °N, 120.8136 °E
 *
 * Scale at this latitude:
 *   0.00009° ≈ 10 m (lat)
 *   0.00009° ≈ 10 m (lng)
 *
 * The roads below trace actual streets and walkways visible on the Mapbox
 * basemap.  Nodes are auto-interpolated every ~12 m, then intersections
 * are auto-detected so the A* algorithm naturally follows roads.
 */

function getCampusRoads(): RoadSegment[] {
  return [
    // ================================================================
    // MAJOR PERIMETER ROADS
    // ================================================================

    // Capitol Drive — main E-W road south of campus
    {
      id: "capitol_dr",
      waypoints: [
        { lat: 14.8547, lng: 120.8072 },
        { lat: 14.8548, lng: 120.808 },
        { lat: 14.8549, lng: 120.8088 },
        { lat: 14.855, lng: 120.8096 },
        { lat: 14.8551, lng: 120.8104 },
        { lat: 14.8552, lng: 120.811 },
        { lat: 14.8553, lng: 120.8118 },
        { lat: 14.8554, lng: 120.8126 },
        { lat: 14.8554, lng: 120.8133 },
        { lat: 14.8555, lng: 120.814 },
        { lat: 14.8555, lng: 120.8148 },
        { lat: 14.8555, lng: 120.8155 },
        { lat: 14.8556, lng: 120.8162 },
        { lat: 14.8557, lng: 120.817 },
        { lat: 14.8558, lng: 120.8178 },
        { lat: 14.8559, lng: 120.8186 },
      ],
    },

    // Mojon Diversion Road — diagonal road NW of campus
    {
      id: "mojon_div",
      waypoints: [
        { lat: 14.8618, lng: 120.8078 },
        { lat: 14.8612, lng: 120.8076 },
        { lat: 14.8605, lng: 120.8074 },
        { lat: 14.8598, lng: 120.8074 },
        { lat: 14.8591, lng: 120.8075 },
        { lat: 14.8584, lng: 120.8076 },
        { lat: 14.8577, lng: 120.8078 },
        { lat: 14.857, lng: 120.8078 },
        { lat: 14.8563, lng: 120.8076 },
        { lat: 14.8556, lng: 120.8074 },
        { lat: 14.8549, lng: 120.8072 },
      ],
    },

    // ================================================================
    // NORTH-SOUTH CAMPUS ROADS (ordered West → East)
    // ================================================================

    // West campus boundary road (N-S)
    {
      id: "ns_west",
      waypoints: [
        { lat: 14.8554, lng: 120.811 },
        { lat: 14.8558, lng: 120.811 },
        { lat: 14.8563, lng: 120.8111 },
        { lat: 14.8568, lng: 120.8111 },
        { lat: 14.8573, lng: 120.8112 },
        { lat: 14.8578, lng: 120.8112 },
        { lat: 14.8583, lng: 120.8112 },
        { lat: 14.8588, lng: 120.8113 },
        { lat: 14.8593, lng: 120.8113 },
        { lat: 14.8598, lng: 120.8114 },
        { lat: 14.8603, lng: 120.8114 },
        { lat: 14.8608, lng: 120.8114 },
      ],
    },

    // Mid-west N-S road (interior)
    {
      id: "ns_midw",
      waypoints: [
        { lat: 14.8554, lng: 120.8121 },
        { lat: 14.8558, lng: 120.8121 },
        { lat: 14.8563, lng: 120.8121 },
        { lat: 14.8568, lng: 120.8122 },
        { lat: 14.8573, lng: 120.8122 },
        { lat: 14.8578, lng: 120.8122 },
        { lat: 14.8583, lng: 120.8123 },
        { lat: 14.8588, lng: 120.8123 },
        { lat: 14.8593, lng: 120.8123 },
        { lat: 14.8598, lng: 120.8124 },
        { lat: 14.8603, lng: 120.8124 },
        { lat: 14.8608, lng: 120.8124 },
      ],
    },

    // Central N-S road (main campus arterial)
    {
      id: "ns_central",
      waypoints: [
        { lat: 14.8554, lng: 120.8133 },
        { lat: 14.8557, lng: 120.8133 },
        { lat: 14.856, lng: 120.8133 },
        { lat: 14.8563, lng: 120.8134 },
        { lat: 14.8566, lng: 120.8134 },
        { lat: 14.8569, lng: 120.8134 },
        { lat: 14.8572, lng: 120.8135 },
        { lat: 14.8575, lng: 120.8135 },
        { lat: 14.8578, lng: 120.8135 },
        { lat: 14.8581, lng: 120.8135 },
        { lat: 14.8584, lng: 120.8136 },
        { lat: 14.8587, lng: 120.8136 },
        { lat: 14.859, lng: 120.8136 },
        { lat: 14.8593, lng: 120.8136 },
        { lat: 14.8596, lng: 120.8136 },
        { lat: 14.8599, lng: 120.8137 },
        { lat: 14.8602, lng: 120.8137 },
        { lat: 14.8605, lng: 120.8137 },
        { lat: 14.8608, lng: 120.8137 },
      ],
    },

    // Mid-east N-S road (interior)
    {
      id: "ns_mide",
      waypoints: [
        { lat: 14.8555, lng: 120.8145 },
        { lat: 14.8558, lng: 120.8145 },
        { lat: 14.8563, lng: 120.8146 },
        { lat: 14.8568, lng: 120.8146 },
        { lat: 14.8573, lng: 120.8146 },
        { lat: 14.8578, lng: 120.8147 },
        { lat: 14.8583, lng: 120.8147 },
        { lat: 14.8588, lng: 120.8147 },
        { lat: 14.8593, lng: 120.8147 },
        { lat: 14.8598, lng: 120.8148 },
        { lat: 14.8603, lng: 120.8148 },
        { lat: 14.8608, lng: 120.8148 },
      ],
    },

    // East campus boundary road (N-S)
    {
      id: "ns_east",
      waypoints: [
        { lat: 14.8555, lng: 120.8157 },
        { lat: 14.8558, lng: 120.8157 },
        { lat: 14.8563, lng: 120.8157 },
        { lat: 14.8568, lng: 120.8157 },
        { lat: 14.8573, lng: 120.8158 },
        { lat: 14.8578, lng: 120.8158 },
        { lat: 14.8583, lng: 120.8158 },
        { lat: 14.8588, lng: 120.8158 },
        { lat: 14.8593, lng: 120.8158 },
        { lat: 14.8598, lng: 120.8158 },
        { lat: 14.8603, lng: 120.8158 },
        { lat: 14.8608, lng: 120.8158 },
      ],
    },

    // Far-east N-S road (beyond campus fence)
    {
      id: "ns_fareast",
      waypoints: [
        { lat: 14.8556, lng: 120.817 },
        { lat: 14.8563, lng: 120.8169 },
        { lat: 14.857, lng: 120.8168 },
        { lat: 14.8577, lng: 120.8167 },
        { lat: 14.8584, lng: 120.8166 },
        { lat: 14.8591, lng: 120.8165 },
        { lat: 14.8598, lng: 120.8164 },
        { lat: 14.8605, lng: 120.8163 },
        { lat: 14.8612, lng: 120.8162 },
      ],
    },

    // ================================================================
    // EAST-WEST CAMPUS ROADS (ordered South → North)
    // ================================================================

    // South campus E-W road (just inside south boundary)
    {
      id: "ew_south",
      waypoints: [
        { lat: 14.8562, lng: 120.811 },
        { lat: 14.8562, lng: 120.8117 },
        { lat: 14.8562, lng: 120.8124 },
        { lat: 14.8562, lng: 120.8131 },
        { lat: 14.8562, lng: 120.8138 },
        { lat: 14.8562, lng: 120.8146 },
        { lat: 14.8562, lng: 120.8153 },
        { lat: 14.8562, lng: 120.816 },
      ],
    },

    // Lower-mid campus E-W road
    {
      id: "ew_lo",
      waypoints: [
        { lat: 14.8569, lng: 120.8111 },
        { lat: 14.8569, lng: 120.8118 },
        { lat: 14.8569, lng: 120.8125 },
        { lat: 14.8569, lng: 120.8132 },
        { lat: 14.8569, lng: 120.814 },
        { lat: 14.8569, lng: 120.8147 },
        { lat: 14.8569, lng: 120.8155 },
        { lat: 14.8569, lng: 120.816 },
      ],
    },

    // Central campus E-W road (main cross-road)
    {
      id: "ew_central",
      waypoints: [
        { lat: 14.8576, lng: 120.8112 },
        { lat: 14.8576, lng: 120.8118 },
        { lat: 14.8576, lng: 120.8125 },
        { lat: 14.8576, lng: 120.8132 },
        { lat: 14.8576, lng: 120.814 },
        { lat: 14.8576, lng: 120.8147 },
        { lat: 14.8576, lng: 120.8155 },
        { lat: 14.8576, lng: 120.8162 },
      ],
    },

    // Upper-mid campus E-W road
    {
      id: "ew_upmid",
      waypoints: [
        { lat: 14.8583, lng: 120.8112 },
        { lat: 14.8583, lng: 120.8118 },
        { lat: 14.8583, lng: 120.8125 },
        { lat: 14.8583, lng: 120.8132 },
        { lat: 14.8583, lng: 120.814 },
        { lat: 14.8583, lng: 120.8147 },
        { lat: 14.8583, lng: 120.8155 },
        { lat: 14.8583, lng: 120.8162 },
      ],
    },

    // North campus E-W road
    {
      id: "ew_north",
      waypoints: [
        { lat: 14.859, lng: 120.8113 },
        { lat: 14.859, lng: 120.812 },
        { lat: 14.859, lng: 120.8127 },
        { lat: 14.859, lng: 120.8134 },
        { lat: 14.859, lng: 120.8141 },
        { lat: 14.859, lng: 120.8148 },
        { lat: 14.859, lng: 120.8155 },
        { lat: 14.859, lng: 120.8162 },
      ],
    },

    // Upper north campus E-W road
    {
      id: "ew_unorth",
      waypoints: [
        { lat: 14.8597, lng: 120.8113 },
        { lat: 14.8597, lng: 120.812 },
        { lat: 14.8597, lng: 120.8127 },
        { lat: 14.8597, lng: 120.8134 },
        { lat: 14.8597, lng: 120.8141 },
        { lat: 14.8597, lng: 120.8148 },
        { lat: 14.8597, lng: 120.8155 },
        { lat: 14.8597, lng: 120.8162 },
      ],
    },

    // Far north campus E-W road (top boundary)
    {
      id: "ew_fnorth",
      waypoints: [
        { lat: 14.8605, lng: 120.8114 },
        { lat: 14.8605, lng: 120.812 },
        { lat: 14.8605, lng: 120.8127 },
        { lat: 14.8605, lng: 120.8134 },
        { lat: 14.8605, lng: 120.8141 },
        { lat: 14.8605, lng: 120.8148 },
        { lat: 14.8605, lng: 120.8155 },
        { lat: 14.8605, lng: 120.8162 },
      ],
    },

    // ================================================================
    // CONNECTING ROADS & WALKWAYS
    // ================================================================

    // West connector: Mojon Diversion Rd → campus west
    {
      id: "conn_mojon_w",
      waypoints: [
        { lat: 14.8577, lng: 120.8078 },
        { lat: 14.8577, lng: 120.8085 },
        { lat: 14.8577, lng: 120.8092 },
        { lat: 14.8577, lng: 120.8099 },
        { lat: 14.8578, lng: 120.8106 },
        { lat: 14.8578, lng: 120.8112 },
      ],
    },

    // NW connector: Mojon Diversion Rd → campus NW
    {
      id: "conn_mojon_nw",
      waypoints: [
        { lat: 14.8598, lng: 120.8074 },
        { lat: 14.8598, lng: 120.8082 },
        { lat: 14.8599, lng: 120.809 },
        { lat: 14.86, lng: 120.8098 },
        { lat: 14.8601, lng: 120.8106 },
        { lat: 14.8603, lng: 120.8114 },
      ],
    },

    // SW connector: Capitol Dr → campus SW corner
    {
      id: "conn_cap_sw",
      waypoints: [
        { lat: 14.855, lng: 120.8096 },
        { lat: 14.8553, lng: 120.81 },
        { lat: 14.8556, lng: 120.8104 },
        { lat: 14.8559, lng: 120.8108 },
        { lat: 14.8562, lng: 120.811 },
      ],
    },

    // S connector: Capitol Dr → campus main gate (central)
    {
      id: "conn_cap_gate",
      waypoints: [
        { lat: 14.8554, lng: 120.8133 },
        { lat: 14.8557, lng: 120.8133 },
        { lat: 14.856, lng: 120.8133 },
        { lat: 14.8562, lng: 120.8133 },
      ],
    },

    // SE connector: Capitol Dr → campus SE corner
    {
      id: "conn_cap_se",
      waypoints: [
        { lat: 14.8555, lng: 120.8155 },
        { lat: 14.8557, lng: 120.8156 },
        { lat: 14.856, lng: 120.8157 },
        { lat: 14.8562, lng: 120.8157 },
      ],
    },

    // Capitol Dr → far-east N-S road connector
    {
      id: "conn_cap_fe",
      waypoints: [
        { lat: 14.8556, lng: 120.8162 },
        { lat: 14.8556, lng: 120.8166 },
        { lat: 14.8556, lng: 120.817 },
      ],
    },

    // Street south of Capitol Dr (for spots on the other side)
    {
      id: "south_street",
      waypoints: [
        { lat: 14.8542, lng: 120.809 },
        { lat: 14.8542, lng: 120.81 },
        { lat: 14.8543, lng: 120.811 },
        { lat: 14.8543, lng: 120.812 },
        { lat: 14.8544, lng: 120.813 },
        { lat: 14.8544, lng: 120.814 },
        { lat: 14.8545, lng: 120.815 },
        { lat: 14.8546, lng: 120.816 },
        { lat: 14.8546, lng: 120.817 },
      ],
    },

    // South-street ↔ Capitol Dr connectors
    {
      id: "conn_ss_cap1",
      waypoints: [
        { lat: 14.8543, lng: 120.811 },
        { lat: 14.8547, lng: 120.811 },
        { lat: 14.8552, lng: 120.811 },
      ],
    },
    {
      id: "conn_ss_cap2",
      waypoints: [
        { lat: 14.8544, lng: 120.813 },
        { lat: 14.8548, lng: 120.8131 },
        { lat: 14.8554, lng: 120.8133 },
      ],
    },
    {
      id: "conn_ss_cap3",
      waypoints: [
        { lat: 14.8545, lng: 120.815 },
        { lat: 14.8549, lng: 120.8151 },
        { lat: 14.8555, lng: 120.8153 },
      ],
    },
    {
      id: "conn_ss_cap4",
      waypoints: [
        { lat: 14.8546, lng: 120.817 },
        { lat: 14.8551, lng: 120.817 },
        { lat: 14.8556, lng: 120.817 },
      ],
    },

    // NE campus road beyond boundary
    {
      id: "ne_road",
      waypoints: [
        { lat: 14.8608, lng: 120.8137 },
        { lat: 14.8611, lng: 120.814 },
        { lat: 14.8614, lng: 120.8145 },
        { lat: 14.8616, lng: 120.815 },
        { lat: 14.8617, lng: 120.8158 },
        { lat: 14.8618, lng: 120.8165 },
      ],
    },

    // North boundary approach road  (far-north E-W → Mojon Div connection)
    {
      id: "conn_north_mojon",
      waypoints: [
        { lat: 14.8608, lng: 120.8114 },
        { lat: 14.861, lng: 120.8108 },
        { lat: 14.8612, lng: 120.81 },
        { lat: 14.8614, lng: 120.8092 },
        { lat: 14.8616, lng: 120.8082 },
        { lat: 14.8618, lng: 120.8078 },
      ],
    },

    // ================================================================
    // INTERIOR DIAGONAL WALKWAYS (improve connectivity)
    // ================================================================

    // Diagonal walkway SW-NE (lower campus)
    {
      id: "diag_sw_ne_lo",
      waypoints: [
        { lat: 14.8562, lng: 120.8117 },
        { lat: 14.8566, lng: 120.8122 },
        { lat: 14.8569, lng: 120.8127 },
        { lat: 14.8573, lng: 120.8132 },
        { lat: 14.8576, lng: 120.8135 },
      ],
    },

    // Diagonal walkway NW-SE (upper campus)
    {
      id: "diag_nw_se_up",
      waypoints: [
        { lat: 14.8597, lng: 120.812 },
        { lat: 14.8593, lng: 120.8127 },
        { lat: 14.859, lng: 120.8134 },
        { lat: 14.8588, lng: 120.814 },
      ],
    },

    // Inner loop walkway (around buildings in campus centre)
    {
      id: "inner_loop_w",
      waypoints: [
        { lat: 14.8572, lng: 120.8128 },
        { lat: 14.8576, lng: 120.8128 },
        { lat: 14.858, lng: 120.8128 },
        { lat: 14.8584, lng: 120.8128 },
        { lat: 14.8588, lng: 120.8129 },
      ],
    },
    {
      id: "inner_loop_e",
      waypoints: [
        { lat: 14.8572, lng: 120.8142 },
        { lat: 14.8576, lng: 120.8142 },
        { lat: 14.858, lng: 120.8142 },
        { lat: 14.8584, lng: 120.8142 },
        { lat: 14.8588, lng: 120.8142 },
      ],
    },
    {
      id: "inner_loop_n",
      waypoints: [
        { lat: 14.8588, lng: 120.8129 },
        { lat: 14.8588, lng: 120.8133 },
        { lat: 14.8588, lng: 120.8137 },
        { lat: 14.8588, lng: 120.8142 },
      ],
    },
    {
      id: "inner_loop_s",
      waypoints: [
        { lat: 14.8572, lng: 120.8128 },
        { lat: 14.8572, lng: 120.8133 },
        { lat: 14.8572, lng: 120.8138 },
        { lat: 14.8572, lng: 120.8142 },
      ],
    },

    // Additional walkways for food area between central and east roads
    {
      id: "walkway_food_ns",
      waypoints: [
        { lat: 14.8565, lng: 120.8139 },
        { lat: 14.8569, lng: 120.8139 },
        { lat: 14.8573, lng: 120.8139 },
      ],
    },

    // Walkway between campus south and Route 6/20 area
    {
      id: "walkway_r6_r20",
      waypoints: [
        { lat: 14.8563, lng: 120.8131 },
        { lat: 14.8566, lng: 120.813 },
        { lat: 14.8569, lng: 120.813 },
      ],
    },

    // Extended NE perimeter walkway
    {
      id: "walkway_ne_peri",
      waypoints: [
        { lat: 14.8603, lng: 120.8155 },
        { lat: 14.8606, lng: 120.8158 },
        { lat: 14.8608, lng: 120.8162 },
        { lat: 14.861, lng: 120.8166 },
      ],
    },
  ];
}

// ============================================================================
// Graph Builder
// ============================================================================

/**
 * Build a dense campus walkway graph for A* pathfinding.
 *
 * The graph is constructed in three passes:
 *   1.  **Populate** – for every road segment, generate densified nodes and
 *       add sequential edges.
 *   2.  **Merge intersections** – when two nodes from *different* roads are
 *       closer than INTERSECTION_MERGE_DISTANCE, add a zero-turn-penalty
 *       bidirectional edge so routes can transfer between roads.
 *   3.  **Validate** – log graph statistics.
 */
export function buildCampusGraph(): PathfindingGraph {
  const graph = new PathfindingGraph();
  const roads = getCampusRoads();

  // Track all generated node IDs per road (for intersection detection)
  const roadNodeIds: Map<string, string[]> = new Map();

  let totalEdges = 0;

  // — Pass 1: Add nodes & edges along each road —
  for (const road of roads) {
    const dense = interpolateRoad(road.waypoints, ROAD_NODE_SPACING);
    const ids: string[] = [];

    for (let i = 0; i < dense.length; i++) {
      const pt = dense[i];
      const nodeId = `${road.id}_${i}`;
      graph.addNode(nodeId, { latitude: pt.lat, longitude: pt.lng });
      ids.push(nodeId);

      // Connect to previous node on the same road
      if (i > 0) {
        graph.addEdge(ids[i - 1], nodeId);
        totalEdges++;
      }
    }

    roadNodeIds.set(road.id, ids);
  }

  // — Pass 2: Auto-detect intersections between different roads —
  const roadEntries = Array.from(roadNodeIds.entries());

  for (let r1 = 0; r1 < roadEntries.length; r1++) {
    const [_roadId1, ids1] = roadEntries[r1];
    for (let r2 = r1 + 1; r2 < roadEntries.length; r2++) {
      const [_roadId2, ids2] = roadEntries[r2];

      // Quick AABB overlap test to avoid N² distance checks for distant roads
      if (!roadsCouldIntersect(graph, ids1, ids2)) continue;

      // For each node in road1, find the closest node in road2
      for (const id1 of ids1) {
        const n1 = graph.getNode(id1);
        if (!n1) continue;

        let bestDist = Infinity;
        let bestId2 = "";

        for (const id2 of ids2) {
          const n2 = graph.getNode(id2);
          if (!n2) continue;

          const d = haversineMeters(
            n1.coordinate.latitude,
            n1.coordinate.longitude,
            n2.coordinate.latitude,
            n2.coordinate.longitude,
          );
          if (d < bestDist) {
            bestDist = d;
            bestId2 = id2;
          }
        }

        if (bestDist <= INTERSECTION_MERGE_DISTANCE && bestId2) {
          // Only add if not already connected
          if (!n1.neighbors.has(bestId2)) {
            graph.addEdge(id1, bestId2);
            totalEdges++;
          }
        }
      }
    }
  }

  logger.log("[A*] Campus graph built (dense road network)", {
    nodes: graph.size,
    edges: totalEdges,
    roads: roads.length,
  });

  return graph;
}

/**
 * Quick bounding-box overlap check so we don't do expensive N² distance
 * computation between road pairs that are far apart.
 */
function roadsCouldIntersect(
  graph: PathfindingGraph,
  ids1: string[],
  ids2: string[],
): boolean {
  const pad = INTERSECTION_MERGE_DISTANCE / 111_000; // rough degree padding

  let min1Lat = Infinity,
    max1Lat = -Infinity,
    min1Lng = Infinity,
    max1Lng = -Infinity;
  for (const id of ids1) {
    const n = graph.getNode(id);
    if (!n) continue;
    if (n.coordinate.latitude < min1Lat) min1Lat = n.coordinate.latitude;
    if (n.coordinate.latitude > max1Lat) max1Lat = n.coordinate.latitude;
    if (n.coordinate.longitude < min1Lng) min1Lng = n.coordinate.longitude;
    if (n.coordinate.longitude > max1Lng) max1Lng = n.coordinate.longitude;
  }

  let min2Lat = Infinity,
    max2Lat = -Infinity,
    min2Lng = Infinity,
    max2Lng = -Infinity;
  for (const id of ids2) {
    const n = graph.getNode(id);
    if (!n) continue;
    if (n.coordinate.latitude < min2Lat) min2Lat = n.coordinate.latitude;
    if (n.coordinate.latitude > max2Lat) max2Lat = n.coordinate.latitude;
    if (n.coordinate.longitude < min2Lng) min2Lng = n.coordinate.longitude;
    if (n.coordinate.longitude > max2Lng) max2Lng = n.coordinate.longitude;
  }

  // Expand both boxes by the merge distance
  return !(
    max1Lat + pad < min2Lat - pad ||
    min1Lat - pad > max2Lat + pad ||
    max1Lng + pad < min2Lng - pad ||
    min1Lng - pad > max2Lng + pad
  );
}

// ============================================================================
// GeoJSON Conversion
// ============================================================================

/**
 * Convert A* path result to GeoJSON LineString for map display.
 *
 * Applies lightweight Ramer-Douglas-Peucker smoothing so the rendered line
 * doesn't have micro-zigzag artefacts from very dense graph nodes.
 */
export function pathToGeoJSON(
  path: Coordinate[],
): GeoJSON.Feature<GeoJSON.LineString> {
  const smoothed = smoothPath(path);

  return {
    type: "Feature",
    properties: {},
    geometry: {
      type: "LineString",
      coordinates: smoothed.map((c) => [c.longitude, c.latitude]),
    },
  };
}

/**
 * Lightweight Ramer-Douglas-Peucker simplification to remove
 * unnecessary intermediate points while preserving the route shape.
 *
 * epsilon is in degrees (~1 m at this latitude ≈ 0.000009°).
 */
function smoothPath(path: Coordinate[], epsilon = 0.000025): Coordinate[] {
  if (path.length <= 2) return path;

  // Find the point with the maximum perpendicular distance
  let maxDist = 0;
  let maxIdx = 0;
  const start = path[0];
  const end = path[path.length - 1];

  for (let i = 1; i < path.length - 1; i++) {
    const d = perpendicularDistance(path[i], start, end);
    if (d > maxDist) {
      maxDist = d;
      maxIdx = i;
    }
  }

  if (maxDist > epsilon) {
    const left = smoothPath(path.slice(0, maxIdx + 1), epsilon);
    const right = smoothPath(path.slice(maxIdx), epsilon);
    return [...left.slice(0, -1), ...right];
  }

  return [start, end];
}

function perpendicularDistance(
  point: Coordinate,
  lineStart: Coordinate,
  lineEnd: Coordinate,
): number {
  const dx = lineEnd.longitude - lineStart.longitude;
  const dy = lineEnd.latitude - lineStart.latitude;

  if (dx === 0 && dy === 0) {
    return Math.sqrt(
      (point.longitude - lineStart.longitude) ** 2 +
        (point.latitude - lineStart.latitude) ** 2,
    );
  }

  const t = Math.max(
    0,
    Math.min(
      1,
      ((point.longitude - lineStart.longitude) * dx +
        (point.latitude - lineStart.latitude) * dy) /
        (dx * dx + dy * dy),
    ),
  );

  const projLng = lineStart.longitude + t * dx;
  const projLat = lineStart.latitude + t * dy;

  return Math.sqrt(
    (point.longitude - projLng) ** 2 + (point.latitude - projLat) ** 2,
  );
}
