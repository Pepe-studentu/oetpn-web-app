# Visual Cues Highlighting System

## Overview

The highlighting system shows users which transitions and arcs will fire in the next simulation step. Two visual states are displayed:
- **Green** (fireable): Transitions that will fire immediately (delay=0) and their connected arcs
- **Orange** (scheduled): Transitions waiting to fire (remainingDelay > 0) and their connected arcs

Highlighting is automatically invalidated when the net is modified (added/deleted/edited nodes/edges/arcs), ensuring predictions never become stale.

---

## How It Works

### 1. Prediction Computation
After `step()`, `reset()`, or when a network message is received, a "dry-run" simulation is performed on a cloned state:

**File:** `src/engine/predictNextStep.ts`
- Function: `predictNextStep(places, transitions, edges, executionList, currentTick, netId, networkMessageQueue)`
- Runs full `executeTick()` including cascading on cloned state
- Includes pending network messages in the dry-run (they're processed at tick start)
- Uses `firedTransitionIds` returned by the engine (ID-based, not log parsing)
- Returns: `{ fireableNow: string[], scheduledDelayed: string[], fireableArcs: string[], scheduledArcs: string[] }`

**Key Logic:**
- `fireableNow` = transition IDs that fired during the dry-run (directly from engine output)
- `scheduledDelayed` = entries in CURRENT executionList with `remainingDelay > 0` that did NOT fire

### 2. Fingerprinting (Validity Detection)
A semantic fingerprint captures only state changes relevant to Petri net behavior (not position changes):

**File:** `src/utils/fingerprint.ts`
- Function: `computeFingerprint(nodes, edges, executionList, networkMessageQueue)`
- Includes: token counts/values, place types, capacities, transition delays, guard conditions, edge topology, execution list state, pending network messages
- Excludes: node positions, selection state, other visual properties

When the fingerprint changes, the prediction is automatically invalidated.

### 3. State Storage
Prediction and fingerprint are stored together:

**File:** `src/engine/types.ts`
```typescript
interface PredictionState {
  fireableNow: string[];
  scheduledDelayed: string[];
  fireableArcs: string[];
  scheduledArcs: string[];
  fingerprint: SemanticFingerprint;
}
```

Stored in `simulationState.prediction` in `useSimulator` hook.

### 4. Validity Checking & Rendering

**File:** `src/App.tsx`
- Computes current fingerprint from live nodes/edges/executionList
- Compares with stored prediction fingerprint
- If match: prediction is valid, pass highlight data to Canvas
- If mismatch: prediction is null, no highlighting

**File:** `src/components/Canvas.tsx`
- Transforms nodes and edges to add `highlightState: 'fireable' | 'scheduled' | null`
- Passes transformed nodes/edges to React Flow

### 5. Visual Rendering

**TransitionNode:** `src/components/nodes/TransitionNode.tsx`
- Receives `data.highlightState`
- Applies CSS class `highlight-fireable` or `highlight-scheduled`
- Add CSS rules in `TransitionNode.css`

**ArcEdge:** `src/components/edges/ArcEdge.tsx`
- Function `getEdgeColor(selected, highlightState)` returns color based on state
- Green for fireable, orange for scheduled
- Unique marker ID per edge to support dynamic arrowhead color
- Slightly thicker stroke (2.5px) when highlighted

---

## Key Files Summary

| File | Purpose |
|------|---------|
| `src/engine/predictNextStep.ts` | Dry-run prediction engine |
| `src/utils/fingerprint.ts` | Semantic fingerprint computation |
| `src/engine/types.ts` | `PredictionState` type definition |
| `src/hooks/useSimulator.ts` | Computes prediction after step/reset |
| `src/App.tsx` | Validates prediction, passes to Canvas |
| `src/components/Canvas.tsx` | Transforms nodes/edges with highlight state |
| `src/components/nodes/TransitionNode.tsx` | Renders transition with highlight CSS |
| `src/components/nodes/TransitionNode.css` | **Add highlight styles here** |
| `src/components/edges/ArcEdge.tsx` | Renders edge with dynamic color/stroke |

---

## Data Flow

```
step()/reset()
    ↓
useSimulator: executeTick() + predictNextStep() + computeFingerprint()
    ↓
prediction state: { fireableNow, scheduledDelayed, fireableArcs, scheduledArcs, fingerprint }
    ↓
App.tsx: currentFingerprint vs prediction.fingerprint
    ↓
validPrediction (if fingerprints match, else null)
    ↓
Canvas: Transform nodes/edges with highlightState
    ↓
TransitionNode/ArcEdge: Apply highlight colors (green/orange)
    ↓
User sees visual cues for next tick
```

---

## Invalidation Triggers

Highlighting is automatically cleared when:
- User adds/deletes a place or transition
- User adds/deletes an arc
- User modifies node/edge/arc data (guards, capacity, delay, etc.)
- User edits tokens manually
- User presses Undo (clears all highlighting)

Does NOT invalidate on:
- Dragging nodes (position change only)
- Pan/zoom
- Selection changes

---

## Styling Notes

Add highlight styles to `src/components/nodes/TransitionNode.css`:

```css
/* Fireable transition (will fire immediately) */
.transition-node.highlight-fireable .transition-rect {
  background-color: #4CAF50; /* Green */
  box-shadow: 0 0 0 2px rgba(76, 175, 80, 0.5);
}

/* Scheduled transition (waiting, will fire later) */
.transition-node.highlight-scheduled .transition-rect {
  background-color: #FF9800; /* Orange */
  box-shadow: 0 0 0 2px rgba(255, 152, 0, 0.5);
}
```

Arc highlighting is handled dynamically in `ArcEdge.tsx` through stroke color and arrowhead color.

---

## Performance Notes

- Fingerprint computation is memoized (only runs when nodes/edges/executionList change)
- Prediction dry-run executes full `executeTick()` (includes cascading), so it's O(n) where n = transitions
- Happens once per step/reset, not on every render
- Visual highlighting is CSS-based (no JavaScript in render loop)
