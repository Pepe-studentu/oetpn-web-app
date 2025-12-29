import { memo } from 'react';
import { Handle, Position } from 'reactflow';
import type { NodeProps } from 'reactflow';
import type { TransitionData } from '../../types';
import './TransitionNode.css';

const TransitionNode = memo(({ data }: NodeProps<TransitionData>) => {
  return (
    <div className="transition-node">
      <Handle type="target" position={Position.Left} />
      <div className="transition-rect" />
      <div className="transition-label">{data.name}</div>
      {data.delay > 0 && <div className="transition-delay">[{data.delay}]</div>}
      <Handle type="source" position={Position.Right} />
    </div>
  );
});

TransitionNode.displayName = 'TransitionNode';

export default TransitionNode;
