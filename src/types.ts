import type { Node, Edge } from 'reactflow';

// Car token structure
export interface CarToken {
  model: string;
  number: string;
  color: string;
  targets: string[];
  isBus: boolean;
  isTaxi: boolean;
  isPriority: boolean;
}

// Discriminated union for tokens
export type Token =
  | { type: 'integer'; value: number }
  | { type: 'float'; value: number }
  | { type: 'string'; value: string }
  | { type: 'boolean'; value: boolean }
  | { type: 'car'; value: CarToken }
  | { type: 'fuzzy'; value: any };

// Place type definition
export interface PlaceData {
  id: string;
  name: string;
  type: 'integer' | 'float' | 'string' | 'boolean' | 'car' | 'fuzzy';
  tokens: Token[];
  initialTokens: Token[];
  capacity?: number;
  isConstant: boolean;
  count: number; // Cached token count (should always equal tokens.length)
}

// Transition type definition
export interface TransitionData {
  id: string;
  name: string;
  delay: number;
  isAsync: boolean;
  externalDelay: boolean; // If true, delay is sourced from Input1[0]
  tags: string[];
  rotation: number; // Rotation in degrees: 0-315 in 45° increments, default 0 (vertical)
  guards: import('./models/guards').Guard[]; // Guard mappings (condition → activations)
}

// Arc/Edge type definition
export interface ArcData {
  id: string;
  source: string; // Source node ID (from React Flow Edge)
  target: string; // Target node ID (from React Flow Edge)
  priority: number;
  sourceType: 'place' | 'transition';
  targetType: 'place' | 'transition';
  curvature: number; // Offset for control point along perpendicular (-200 to 200, default 0)
}

// React Flow Node types
export type PlaceNode = Node<PlaceData, 'place'>;
export type TransitionNode = Node<TransitionData, 'transition'>;

// React Flow Edge type
export type ArcEdge = Edge<ArcData>;

// Selection state type
export interface SelectedElement {
  type: 'place' | 'transition' | 'arc' | null;
  id: string | null;
}

// Counter for auto-generating unique names
export let placeCounter = 0;
export let transitionCounter = 0;

export function resetCounters() {
  placeCounter = 0;
  transitionCounter = 0;
}

export function syncPlaceCounter(value: number) {
  placeCounter = value;
}

export function syncTransitionCounter(value: number) {
  transitionCounter = value;
}

export function getNextPlaceName(): string {
  return `p${++placeCounter}`;
}

export function getNextTransitionName(): string {
  return `t${++transitionCounter}`;
}
