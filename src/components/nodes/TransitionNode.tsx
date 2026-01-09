import { memo } from 'react';
import { Handle, Position } from 'reactflow';
import type { NodeProps } from 'reactflow';
import type { TransitionData } from '../../types';
import './TransitionNode.css';

// Extended data type with optional highlight state
interface TransitionNodeData extends TransitionData {
  highlightState?: 'fireable' | 'scheduled' | null;
}

const TransitionNode = memo(({ data, selected }: NodeProps<TransitionNodeData>) => {
  const rotation = data.rotation || 0; // Default to 0° (vertical) if not set
  const highlightClass = data.highlightState ? `highlight-${data.highlightState}` : '';

  return (
    <div
      className={`transition-node ${selected ? 'selected' : ''} ${highlightClass}`}
      style={{ transform: `rotate(${rotation}deg)` }}
    >
      {/* Handles positioned at center of rectangle - invisible but functional */}
      <Handle
        type="target"
        position={Position.Left}
        style={{
          position: 'absolute',
          left: '50%',
          top: '50%',
          transform: 'translate(-50%, -50%)',
          opacity: 0,
          pointerEvents: 'none'
        }}
      />
      <Handle
        type="source"
        position={Position.Left}
        style={{
          position: 'absolute',
          left: '50%',
          top: '50%',
          transform: 'translate(-50%, -50%)',
          opacity: 0,
          pointerEvents: 'none'
        }}
      />
      <div className="transition-rect" />
      <div className="transition-label" style={{ transform: `translateX(-50%) rotate(-${rotation}deg)` }}>
        {data.name}
      </div>
      {data.delay > 0 && (
        <div className="transition-delay" style={{ transform: `translateX(-50%) rotate(-${rotation}deg)` }}>
          [{data.delay}]
        </div>
      )}
    </div>
  );
});

TransitionNode.displayName = 'TransitionNode';

export default TransitionNode;
