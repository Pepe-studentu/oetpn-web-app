import type { Node, Edge } from 'reactflow';
import type { ArcData } from '../types';

/**
 * Validates if a connection between two nodes is allowed.
 * Only Place→Transition and Transition→Place connections are valid.
 * Also prevents duplicate arcs between the same source and target.
 */
export function isValidConnection(
  sourceId: string,
  targetId: string,
  nodes: Node[],
  edges: Edge<ArcData>[]
): boolean {
  const sourceNode = nodes.find((n) => n.id === sourceId);
  const targetNode = nodes.find((n) => n.id === targetId);

  // Both nodes must exist
  if (!sourceNode || !targetNode) return false;

  // Nodes must be different types (place→transition or transition→place)
  if (sourceNode.type === targetNode.type) return false;

  // Check for duplicate arc (same source and target)
  const duplicateExists = edges.some(
    (edge) => edge.source === sourceId && edge.target === targetId
  );
  if (duplicateExists) return false;

  // Valid connection
  return true;
}

/**
 * Gets the next available priority number for an arc.
 * Priority is relative to the TRANSITION, not the place.
 * - For input arcs (Place → Transition): Count arcs targeting the transition
 * - For output arcs (Transition → Place): Count arcs sourced from the transition
 */
export function getNextPriority(
  sourceId: string,
  targetId: string,
  nodes: Node[],
  edges: Edge<ArcData>[]
): number {
  const sourceNode = nodes.find((n) => n.id === sourceId);
  const targetNode = nodes.find((n) => n.id === targetId);

  if (!sourceNode || !targetNode) return 1;

  let transitionId: string;
  let relevantEdges: Edge<ArcData>[];

  if (sourceNode.type === 'place' && targetNode.type === 'transition') {
    // Input arc: Place → Transition
    // Count all arcs targeting this transition
    transitionId = targetId;
    relevantEdges = edges.filter((edge) => edge.target === transitionId);
  } else if (sourceNode.type === 'transition' && targetNode.type === 'place') {
    // Output arc: Transition → Place
    // Count all arcs sourced from this transition
    transitionId = sourceId;
    relevantEdges = edges.filter((edge) => edge.source === transitionId);
  } else {
    return 1;
  }

  if (relevantEdges.length === 0) return 1;

  // Find all existing priorities and sort them
  const existingPriorities = new Set(
    relevantEdges.map((edge) => edge.data?.priority || 0).filter(p => p > 0)
  );

  // Find the first missing number starting from 1
  let nextPriority = 1;
  while (existingPriorities.has(nextPriority)) {
    nextPriority++;
  }

  return nextPriority;
}
