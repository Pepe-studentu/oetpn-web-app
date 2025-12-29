import type { Node, Edge } from 'reactflow';
import type { ArcData } from '../types';

/**
 * Validates if a connection between two nodes is allowed.
 * Only Place→Transition and Transition→Place connections are valid.
 */
export function isValidConnection(
  sourceId: string,
  targetId: string,
  nodes: Node[]
): boolean {
  const sourceNode = nodes.find((n) => n.id === sourceId);
  const targetNode = nodes.find((n) => n.id === targetId);

  // Both nodes must exist
  if (!sourceNode || !targetNode) return false;

  // Nodes must be different types (place→transition or transition→place)
  if (sourceNode.type === targetNode.type) return false;

  // Valid connection
  return true;
}

/**
 * Gets the next available priority number for a target node.
 * Returns max(existing priorities) + 1, or 1 if no existing edges.
 */
export function getNextPriority(
  targetId: string,
  edges: Edge<ArcData>[]
): number {
  const targetEdges = edges.filter((edge) => edge.target === targetId);

  if (targetEdges.length === 0) return 1;

  const maxPriority = Math.max(
    ...targetEdges.map((edge) => edge.data?.priority || 0)
  );

  return maxPriority + 1;
}
