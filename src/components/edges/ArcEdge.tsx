import { memo } from 'react';
import type { EdgeProps } from 'reactflow';
import { BaseEdge, EdgeLabelRenderer, getStraightPath } from 'reactflow';
import type { ArcData } from '../../types';
import './ArcEdge.css';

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
    // DEBUG: Log coordinates to console
    console.log('ArcEdge coordinates:', {
      id,
      sourceX,
      sourceY,
      targetX,
      targetY,
      markerEnd,
    });

    // Calculate direction vector
    const dx = targetX - sourceX;
    const dy = targetY - sourceY;
    const length = Math.sqrt(dx * dx + dy * dy);

    // Normalize direction
    const unitX = dx / length;
    const unitY = dy / length;

    // Calculate offset based on node type
    // Places are circles with radius 30px, transitions are 9px × 60px rectangles
    const sourceOffset = data?.sourceType === 'place' ? 30 : 5;
    const targetOffset = data?.targetType === 'place' ? 30 : 5;

    // Adjust start and end points to account for shape size
    const adjustedSourceX = sourceX + unitX * sourceOffset;
    const adjustedSourceY = sourceY + unitY * sourceOffset;
    const adjustedTargetX = targetX - unitX * targetOffset;
    const adjustedTargetY = targetY - unitY * targetOffset;

    // Get the path using React Flow's utility with adjusted coordinates
    const [edgePath] = getStraightPath({
      sourceX: adjustedSourceX,
      sourceY: adjustedSourceY,
      targetX: adjustedTargetX,
      targetY: adjustedTargetY,
    });

    // Calculate priority badge position (50px from target along adjusted line)
    const adjustedLength = length - sourceOffset - targetOffset;
    const shouldShowBadge = adjustedLength >= 60;
    const badgeX = shouldShowBadge ? adjustedTargetX - unitX * 50 : 0;
    const badgeY = shouldShowBadge ? adjustedTargetY - unitY * 50 : 0;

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
