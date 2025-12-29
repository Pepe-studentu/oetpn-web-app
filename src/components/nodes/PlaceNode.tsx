import { memo } from 'react';
import { Handle, Position } from 'reactflow';
import type { NodeProps } from 'reactflow';
import type { PlaceData } from '../../types';
import './PlaceNode.css';

const PlaceNode = memo(({ data }: NodeProps<PlaceData>) => {
  return (
    <div className="place-node">
      <Handle type="target" position={Position.Top} />
      <div className="place-circle" />
      <div className="place-label">{data.name}</div>
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
});

PlaceNode.displayName = 'PlaceNode';

export default PlaceNode;
