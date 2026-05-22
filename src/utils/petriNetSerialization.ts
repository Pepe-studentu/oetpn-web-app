import type { Node, Edge } from 'reactflow';
import type { PlaceData, TransitionData, ArcData } from '../types';
import type {
  PetriNet,
  PetriNetPlace,
  PetriNetTransition,
  PetriNetArc,
} from '../models/petriNet';
import { CURRENT_VERSION } from '../models/petriNet';

/**
 * Convert ReactFlow state to clean PetriNet domain model
 */
export function reactFlowToPetriNet(
  nodes: Node[],
  edges: Edge[],
  netId?: string,
  netName?: string
): PetriNet {
  // Extract places from nodes
  const places: PetriNetPlace[] = nodes
    .filter((node) => node.type === 'place')
    .map((node) => {
      const data = node.data as PlaceData;
      return {
        id: data.id,
        name: data.name,
        position: { x: node.position.x, y: node.position.y },
        type: data.type,
        tokens: data.tokens,
        initialTokens: data.initialTokens,
        capacity: data.capacity,
        isConstant: data.isConstant,
        isRandom: data.isRandom,
        randomizerConfig: data.randomizerConfig,
      };
    });

  // Extract transitions from nodes
  const transitions: PetriNetTransition[] = nodes
    .filter((node) => node.type === 'transition')
    .map((node) => {
      const data = node.data as TransitionData;
      return {
        id: data.id,
        name: data.name,
        position: { x: node.position.x, y: node.position.y },
        delay: data.delay,
        isAsync: data.isAsync,
        externalDelay: data.externalDelay,
        tags: data.tags,
        rotation: data.rotation,
        guards: data.guards || [], // Include guards
      };
    });

  // Extract arcs from edges
  const arcs: PetriNetArc[] = edges.map((edge) => {
    const data = edge.data as ArcData;
    return {
      id: data.id,
      from: edge.source,
      to: edge.target,
      priority: data.priority,
      curvature: data.curvature,
    };
  });

  return {
    id: `net-${Date.now()}`,
    name: netName || 'Untitled Net',
    netId: netId || `net${Date.now()}`,
    places,
    transitions,
    arcs,
    metadata: {
      createdAt: Date.now(),
      modifiedAt: Date.now(),
      version: CURRENT_VERSION,
    },
  };
}

/**
 * Convert PetriNet domain model to ReactFlow state
 */
export function petriNetToReactFlow(net: PetriNet): {
  nodes: Node[];
  edges: Edge[];
} {
  // Convert places to PlaceNode[]
  const placeNodes: Node[] = net.places.map((place) => ({
    id: place.id,
    type: 'place',
    position: place.position,
    data: {
      id: place.id,
      name: place.name,
      type: place.type,
      tokens: place.tokens,
      initialTokens: place.initialTokens,
      capacity: place.capacity,
      isConstant: place.isConstant,
      count: place.tokens.length, // Ensure count is synced with tokens
      isRandom: place.isRandom ?? false, // Default to false for v1.0.0 compatibility
      randomizerConfig: place.randomizerConfig ?? null, // Default to null for v1.0.0 compatibility
    } as PlaceData,
  }));

  // Convert transitions to TransitionNode[]
  const transitionNodes: Node[] = net.transitions.map((transition) => ({
    id: transition.id,
    type: 'transition',
    position: transition.position,
    data: {
      id: transition.id,
      name: transition.name,
      delay: transition.delay,
      isAsync: transition.isAsync,
      externalDelay: transition.externalDelay,
      tags: transition.tags,
      rotation: transition.rotation,
      guards: transition.guards || [], // Include guards (AST will be reparsed on demand)
    } as TransitionData,
  }));

  const nodes = [...placeNodes, ...transitionNodes];

  // Convert arcs to Edge[] with proper sourceType/targetType
  const edges: Edge[] = net.arcs.map((arc) => {
    // Determine source and target types
    const sourceNode = nodes.find((n) => n.id === arc.from);
    const targetNode = nodes.find((n) => n.id === arc.to);

    const sourceType = sourceNode?.type === 'place' ? 'place' : 'transition';
    const targetType = targetNode?.type === 'place' ? 'place' : 'transition';

    return {
      id: arc.id,
      source: arc.from,
      target: arc.to,
      data: {
        id: arc.id,
        priority: arc.priority,
        sourceType,
        targetType,
        curvature: arc.curvature ?? 0, // Default to 0 for backwards compatibility
      } as ArcData,
    };
  });

  return { nodes, edges };
}

/**
 * Serialize PetriNet to JSON string
 */
export function serializeNet(net: PetriNet): string {
  return JSON.stringify(
    {
      version: net.metadata.version,
      net,
    },
    null,
    2
  );
}

/**
 * Deserialize JSON string to PetriNet
 */
export function deserializeNet(json: string): PetriNet {
  const parsed = JSON.parse(json);

  if (!parsed.net || !parsed.net.id || !Array.isArray(parsed.net.places)) {
    throw new Error('Invalid PetriNet format');
  }

  const net = parsed.net as PetriNet;

  // Ensure backwards compatibility: add externalDelay if missing
  (net.transitions as any[]).forEach((t) => {
    if (!('externalDelay' in t)) {
      t.externalDelay = false;
    }
  });

  // Migrate legacy activation kinds (Add/Sub/Multiply/SetCarTargets) to
  // Expression activations, and patch up old condition syntax that the
  // generalized DSL no longer auto-resolves.
  (net.transitions as any[]).forEach((t) => {
    if (!Array.isArray(t.guards)) return;
    t.guards.forEach((g: any) => {
      if (Array.isArray(g.activations)) {
        g.activations = g.activations.map((a: any) => migrateActivation(a));
      }
      if (g.condition && typeof g.condition.text === 'string') {
        const migrated = migrateConditionText(g.condition.text);
        if (migrated !== g.condition.text) {
          g.condition.text = migrated;
          g.condition.ast = null;
        }
      }
    });
  });

  return net;
}

/**
 * Rewrite legacy property-style routing accessors into method calls.
 *
 * `$N[0].isForMe` used to be a magic property that consulted the firing
 * transition's tags; in the new DSL it's a method that takes the tags
 * explicitly. The migration turns `$N[0].isForMe` into `$N[0].isForMe($t)`
 * so old nets behave identically.
 */
function migrateConditionText(text: string): string {
  return text.replace(/(\$\d+\[\d+\])\.isForMe(?!\s*\()/g, '$1.isForMe($t)');
}

/**
 * Convert one legacy activation into an Expression activation.
 * Leaves modern activation kinds untouched.
 */
function migrateActivation(a: any): any {
  if (!a || typeof a !== 'object') return a;

  const buildInputsRef = (refs: any[]): string[] =>
    refs.map((r) => {
      const idx = typeof r.tokenIndex === 'number' ? r.tokenIndex : 0;
      return `$${r.number}[${idx}]`;
    });

  if (a.type === 'Add' || a.type === 'Sub' || a.type === 'Multiply') {
    const refs = Array.isArray(a.inputs) ? a.inputs : [];
    if (refs.length === 0) return a;
    const operands = buildInputsRef(refs);
    let expr: string;
    if (a.type === 'Add') expr = operands.join(' + ');
    else if (a.type === 'Sub') expr = operands.join(' - ');
    else expr = operands.join(' * ');
    return {
      id: a.id,
      type: 'Expression',
      expression: `$out1 := ${expr}`,
      ast: null,
    };
  }

  if (a.type === 'SetCarTargets') {
    const carNum = a.carInput?.number;
    const stringNum = a.stringInput?.number;
    if (typeof carNum !== 'number' || typeof stringNum !== 'number') return a;
    const expr = `$out1 := $${carNum}[0].withTargets(split($${stringNum}[0], ","))`;
    return {
      id: a.id,
      type: 'Expression',
      expression: expr,
      ast: null,
    };
  }

  // Drop any legacy 'consumeInputs' from a previously-saved Expression: the
  // field no longer exists. Token consumption is now derived from the AST.
  if (a.type === 'Expression' && 'consumeInputs' in a) {
    const { consumeInputs: _drop, ...rest } = a;
    return rest;
  }

  return a;
}
