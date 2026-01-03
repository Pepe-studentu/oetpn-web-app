import { memo } from 'react';
import type { EdgeProps } from 'reactflow';
import { BaseEdge, EdgeLabelRenderer } from 'reactflow';
import type { ArcData } from '../../types';
import './ArcEdge.css';

/**
 * Calculate a point on a quadratic Bezier curve
 * P(t) = (1-t)² * P0 + 2(1-t)t * P1 + t² * P2
 * where P0 = source, P1 = control, P2 = target, t ∈ [0,1]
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

const ArcEdge = memo(
  ({
    id,
    sourceX,
    sourceY,
    targetX,
    targetY,
    data,
    selected,
    markerEnd,
  }: EdgeProps<ArcData>) => {
    // Calculate direction vector
    const dx = targetX - sourceX;
    const dy = targetY - sourceY;
    const length = Math.sqrt(dx * dx + dy * dy);

    // Normalize direction
    const unitX = dx / length;
    const unitY = dy / length;

    // Calculate offset based on node type
    // Places are circles with radius 30px, transitions are 9px × 60px rectangles
    const sourceOffset = data?.sourceType === 'place' ? 30 : 4.5;
    const targetOffset = data?.targetType === 'place' ? 30 : 4.5;

    // Adjust start and end points to account for shape size
    const adjustedSourceX = sourceX + unitX * sourceOffset;
    const adjustedSourceY = sourceY + unitY * sourceOffset;
    const adjustedTargetX = targetX - unitX * targetOffset;
    const adjustedTargetY = targetY - unitY * targetOffset;

    // Get curvature offset (default 0 for straight line)
    const curvature = data?.curvature || 0;

    // Calculate midpoint between adjusted source and target
    const midX = (adjustedSourceX + adjustedTargetX) / 2;
    const midY = (adjustedSourceY + adjustedTargetY) / 2;

    // Calculate perpendicular vector (rotate direction by 90°)
    // perpendicular = (-dy, dx) normalized
    const perpX = -unitY;
    const perpY = unitX;

    // Control point = midpoint + perpendicular * curvature
    const controlX = midX + perpX * curvature;
    const controlY = midY + perpY * curvature;

    // Generate quadratic Bezier path
    const edgePath = `M ${adjustedSourceX},${adjustedSourceY} Q ${controlX},${controlY} ${adjustedTargetX},${adjustedTargetY}`;

    const badgeOffset = 30; 
    const adjustedLength = length - sourceOffset - targetOffset;

    // Calculate t: how far along the curve (0 to 1) the badge should be.
    // We ensure t is at least 0 in case the line is very short.
    const t = adjustedLength > 0 ? Math.max(0, 1 - (badgeOffset / adjustedLength)) : 0.5;
    const shouldShowBadge = adjustedLength >= 60;
    const badgePos = shouldShowBadge
      ? getPointOnQuadraticBezier(
          adjustedSourceX,
          adjustedSourceY,
          controlX, 
          controlY,
          adjustedTargetX,
          adjustedTargetY,
          t
        )
      : { x: 0, y: 0 };
    const badgeX = badgePos.x;
    const badgeY = badgePos.y;

    const priority = data?.priority || 1;

    return (
      <>
        <BaseEdge
          id={id}
          path={edgePath}
          markerEnd={markerEnd}
          style={{
            stroke: selected ? '#2196F3' : '#000',
            strokeWidth: selected ? 3 : 2,
          }}
        />

        {shouldShowBadge && (
          <EdgeLabelRenderer>
            <div
              className={`arc-priority-badge ${selected ? 'selected' : ''}`}
              style={{
                position: 'absolute',
                transform: `translate(-50%, -50%) translate(${badgeX}px, ${badgeY}px)`,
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
