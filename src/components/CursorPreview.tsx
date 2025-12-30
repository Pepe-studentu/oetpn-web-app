import { memo } from 'react';
import { EdgeLabelRenderer } from 'reactflow';
import type { Node } from 'reactflow';
import './CursorPreview.css';

interface CursorPreviewProps {
  mode: 'place' | 'transition' | null;
  connectionMode: boolean;
  cursorPosition: { x: number; y: number } | null;
  isHoveringNode: boolean;
  sourceNodeId: string | null;
  nodes: Node[];
}

const CursorPreview = memo(({
  mode,
  connectionMode,
  cursorPosition,
  isHoveringNode,
  sourceNodeId,
  nodes
}: CursorPreviewProps) => {
  // Don't render if no cursor position
  if (!cursorPosition) return null;

  // Place preview
  if (mode === 'place') {
    // Hide when hovering over nodes
    if (isHoveringNode) return null;
    return (
      <EdgeLabelRenderer>
        <div
          className="cursor-preview-place"
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${cursorPosition.x}px, ${cursorPosition.y}px)`,
            pointerEvents: 'none',
          }}
        >
          <div className="preview-circle" />
        </div>
      </EdgeLabelRenderer>
    );
  }

  // Transition preview
  if (mode === 'transition') {
    // Hide when hovering over nodes
    if (isHoveringNode) return null;
    return (
      <EdgeLabelRenderer>
        <div
          className="cursor-preview-transition"
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${cursorPosition.x}px, ${cursorPosition.y}px)`,
            pointerEvents: 'none',
          }}
        >
          <div className="preview-rect" />
        </div>
      </EdgeLabelRenderer>
    );
  }

  // Connection/Arc preview
  if (connectionMode && sourceNodeId) {
    const sourceNode = nodes.find(n => n.id === sourceNodeId);
    if (!sourceNode) return null;

    const sourceX = sourceNode.position.x;
    const sourceY = sourceNode.position.y;
    const cursorX = cursorPosition.x;
    const cursorY = cursorPosition.y;

    return (
      <EdgeLabelRenderer>
        <svg
          className="cursor-preview-arc"
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: '100%',
            height: '100%',
            overflow: 'visible',
            pointerEvents: 'none',
          }}
        >
          <defs>
            <marker
              id="preview-arrow"
              markerWidth="10"
              markerHeight="10"
              refX="9"
              refY="3"
              orient="auto"
              markerUnits="strokeWidth"
            >
              <path d="M0,0 L0,6 L9,3 z" fill="#000" />
            </marker>
          </defs>
          <path
            d={`M ${sourceX} ${sourceY} L ${cursorX} ${cursorY}`}
            stroke="#000"
            strokeWidth="2"
            fill="none"
            opacity="0.4"
            markerEnd="url(#preview-arrow)"
          />
        </svg>
      </EdgeLabelRenderer>
    );
  }

  return null;
});

CursorPreview.displayName = 'CursorPreview';

export default CursorPreview;
