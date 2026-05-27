import { memo } from 'react';
import type { EdgeProps } from 'reactflow';
import { BaseEdge, EdgeLabelRenderer } from 'reactflow';
import type { ArcData } from '../../types';
import './ArcEdge.css';

// Extended data type with optional highlight state
interface ArcEdgeData extends ArcData {
  highlightState?: 'fireable' | 'scheduled' | null;
  showBadge?: boolean;
}

/**
 * Calculate a point on a quadratic Bezier curve
 */
function getPointOnQuadraticBezier(
  sourceX: number,
  sourceY: number,
  controlX: number,
  controlY: number,
  targetX: number,
  targetY: number,
  t: number
): { x: number; y: number } {
  const t1 = 1 - t;
  const x = t1 * t1 * sourceX + 2 * t1 * t * controlX + t * t * targetX;
  const y = t1 * t1 * sourceY + 2 * t1 * t * controlY + t * t * targetY;
  return { x, y };
}

/**
 * Get edge color based on highlight and selection state
 */
function getEdgeColor(selected: boolean, highlightState?: 'fireable' | 'scheduled' | null): string {
  if (selected) return '#2196F3'; // Selection blue takes priority
  if (highlightState === 'fireable') return '#4CAF50'; // Green for fireable
  if (highlightState === 'scheduled') return '#FF9800'; // Orange for scheduled
  return '#000'; // Default black
}

const ArcEdge = memo(
  ({
    id,
    sourceX,
    sourceY,
    targetX,
    targetY,
    data,
    selected,
  }: EdgeProps<ArcEdgeData>) => {
    const highlightState = data?.highlightState;
    const edgeColor = getEdgeColor(selected ?? false, highlightState);
    const strokeWidth = selected ? 3 : highlightState ? 2.5 : 2;

    // Direction and length (original straight-line distance)
    const dx = targetX - sourceX;
    const dy = targetY - sourceY;
    const length = Math.sqrt(dx * dx + dy * dy);

    if (length === 0) {
      return null; // degenerate case, avoid division by zero
    }

    const unitX = dx / length;
    const unitY = dy / length;

    // Source stays at center (line emerges from under node)
    const adjustedSourceX = sourceX;
    const adjustedSourceY = sourceY;

    // Target ends at border
    const targetRadius = data?.targetType === 'place' ? 30 : 3.5;
    const adjustedTargetX = targetX - unitX * targetRadius;
    const adjustedTargetY = targetY - unitY * targetRadius;

    // Midpoint and perpendicular for control point (using adjusted positions)
    const midX = (adjustedSourceX + adjustedTargetX) / 2;
    const midY = (adjustedSourceY + adjustedTargetY) / 2;

    const perpX = -unitY;
    const perpY = unitX;

    const curvature = data?.curvature || 0;
    const controlX = midX + perpX * curvature;
    const controlY = midY + perpY * curvature;

    // Quadratic Bezier path
    const edgePath = `M ${adjustedSourceX},${adjustedSourceY} Q ${controlX},${controlY} ${adjustedTargetX},${adjustedTargetY}`;

    // Adjusted length for badge positioning
    const adjDx = adjustedTargetX - adjustedSourceX;
    const adjDy = adjustedTargetY - adjustedSourceY;
    const adjustedLength = Math.sqrt(adjDx * adjDx + adjDy * adjDy);

    // Badge (priority label)
    const badgeOffset = 30;
    const shouldShowBadge = length >= 60 && (data?.showBadge !== false); // use original length to avoid hiding on short edges
    const priority = data?.priority || 1;

    const badgeT = adjustedLength > 0 ? Math.max(0, 1 - badgeOffset / adjustedLength) : 0.5;

    const badgePos = shouldShowBadge
      ? getPointOnQuadraticBezier(
          adjustedSourceX,
          adjustedSourceY,
          controlX,
          controlY,
          adjustedTargetX,
          adjustedTargetY,
          badgeT
        )
      : { x: 0, y: 0 };

    // Unique marker ID per edge (so each edge can have its own color marker)
    const markerId = `arc-marker-${id}`;

    return (
      <>
        {/* Fixed-size arrowhead marker that matches edge color */}
        <svg style={{ position: 'absolute', width: 0, height: 0, pointerEvents: 'none' }}>
          <defs>
            <marker
              id={markerId}
              markerWidth="15"
              markerHeight="15"
              refX="12" // tip position
              refY="5"
              orient="auto"
              markerUnits="userSpaceOnUse"
            >
              <path d="M0,0 L12,5 L0,10 Z" fill={edgeColor} />
            </marker>
          </defs>
        </svg>

        <BaseEdge
          id={id}
          path={edgePath}
          markerEnd={`url(#${markerId})`}
          style={{
            stroke: edgeColor,
            strokeWidth: strokeWidth,
          }}
        />

        {shouldShowBadge && (
          <EdgeLabelRenderer>
            <div
              className={`arc-priority-badge ${selected ? 'selected' : ''}`}
              style={{
                position: 'absolute',
                transform: `translate(-50%, -50%) translate(${badgePos.x}px, ${badgePos.y}px)`,
                pointerEvents: 'all',
              }}
            >
              {priority}
            </div>
          </EdgeLabelRenderer>
        )}
      </>
    );
  }
);

ArcEdge.displayName = 'ArcEdge';

export default ArcEdge;