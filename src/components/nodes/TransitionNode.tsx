import { memo } from 'react';
import { Handle, Position } from 'reactflow';
import type { NodeProps } from 'reactflow';
import type { TransitionData } from '../../types';
import './TransitionNode.css';

const TransitionNode = memo(({ data }: NodeProps<TransitionData>) => {
  return (
    <div className="transition-node">
      {/* Handles positioned at center of 60px rectangle (30px from top) */}
      <Handle
        type="target"
        position={Position.Left}
        style={{ left: '50%', top: '30px', transform: 'translate(-50%, -50%)' }}
      />
      <Handle
        type="source"
        position={Position.Left}
        style={{ left: '50%', top: '30px', transform: 'translate(-50%, -50%)' }}
      />
      <div className="transition-rect" />
      <div className="transition-label">{data.name}</div>
      {data.delay > 0 && <div className="transition-delay">[{data.delay}]</div>}
    </div>
  );
});

TransitionNode.displayName = 'TransitionNode';

export default TransitionNode;
