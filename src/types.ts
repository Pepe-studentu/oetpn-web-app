import type { Node, Edge } from 'reactflow';

// Place type definition
export interface PlaceData {
  id: string;
  name: string;
  type: 'integer' | 'float' | 'string' | 'boolean' | 'car' | 'fuzzy';
  tokens: any[];
  capacity?: number;
  isConstant: boolean;
}

// Transition type definition
export interface TransitionData {
  id: string;
  name: string;
  delay: number;
  isAsync: boolean;
  tags: string[];
}

// Arc/Edge type definition
export interface ArcData {
  id: string;
  priority: number;
  sourceType: 'place' | 'transition';
  targetType: 'place' | 'transition';
}

// React Flow Node types
export type PlaceNode = Node<PlaceData, 'place'>;
export type TransitionNode = Node<TransitionData, 'transition'>;

// React Flow Edge type
export type ArcEdge = Edge<ArcData>;

// Counter for auto-generating unique names
export let placeCounter = 0;
export let transitionCounter = 0;

export function resetCounters() {
  placeCounter = 0;
  transitionCounter = 0;
}

export function getNextPlaceName(): string {
  return `p${++placeCounter}`;
}

export function getNextTransitionName(): string {
  return `t${++transitionCounter}`;
}
