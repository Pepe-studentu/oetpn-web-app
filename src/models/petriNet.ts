import type { Token, RandomizerConfig } from '../types';

/**
 * Domain model for OETPN Petri Net - Clean, serializable types for save/load
 */

export const CURRENT_VERSION = '1.1.0';

/**
 * Serializable place representation
 */
export interface PetriNetPlace {
  id: string;
  name: string;
  position: { x: number; y: number };
  type: 'integer' | 'float' | 'string' | 'boolean' | 'car' | 'fuzzy';
  tokens: Token[];
  initialTokens: Token[];
  capacity?: number;
  isConstant: boolean;
  isRandom?: boolean; // Optional for backwards compatibility with v1.0.0
  randomizerConfig?: RandomizerConfig | null; // Optional for backwards compatibility
}

/**
 * Serializable transition representation
 */
export interface PetriNetTransition {
  id: string;
  name: string;
  position: { x: number; y: number };
  delay: number;
  isAsync: boolean;
  externalDelay: boolean; // If true, delay is sourced from Input1[0]
  tags: string[];
  rotation: number; // Rotation in degrees: 0-315 in 45° increments
  guards: import('./guards').Guard[]; // Guard mappings (condition → activations)
}

/**
 * Serializable arc representation
 */
export interface PetriNetArc {
  id: string;
  from: string; // Place or Transition ID
  to: string; // Place or Transition ID
  priority: number;
  curvature?: number; // Optional for backwards compatibility
}

/**
 * Complete Petri Net container
 */
export interface PetriNet {
  id: string; // Unique net ID (for this save)
  name: string; // Display name
  netId: string; // BroadcastChannel identifier ("int1", "Controller", etc.)
  places: PetriNetPlace[];
  transitions: PetriNetTransition[];
  arcs: PetriNetArc[];
  metadata: {
    createdAt: number;
    modifiedAt: number;
    version: string;
  };
}

/**
 * Create an empty Petri Net with default values
 */
export function createEmptyNet(name?: string, netId?: string): PetriNet {
  return {
    id: `net-${Date.now()}`,
    name: name || 'Untitled Net',
    netId: netId || `net${Date.now()}`,
    places: [],
    transitions: [],
    arcs: [],
    metadata: {
      createdAt: Date.now(),
      modifiedAt: Date.now(),
      version: CURRENT_VERSION,
    },
  };
}
