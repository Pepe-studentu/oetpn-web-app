import { memo } from 'react';
import { Handle, Position } from 'reactflow';
import type { NodeProps } from 'reactflow';
import type { TransitionData } from '../../types';
import './TransitionNode.css';

const TransitionNode = memo(({ data, selected }: NodeProps<TransitionData>) => {
  return (
    <div className={`transition-node ${selected ? 'selected' : ''}`}>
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
      <div className="transition-label">{data.name}</div>
      {data.delay > 0 && <div className="transition-delay">[{data.delay}]</div>}
    </div>
  );
});

TransitionNode.displayName = 'TransitionNode';

export default TransitionNode;
