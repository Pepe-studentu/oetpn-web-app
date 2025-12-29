import { memo } from 'react';
import { Handle, Position } from 'reactflow';
import type { NodeProps } from 'reactflow';
import type { PlaceData } from '../../types';
import './PlaceNode.css';

const PlaceNode = memo(({ data }: NodeProps<PlaceData>) => {
  return (
    <div className="place-node">
      {/* Handles positioned at center of 60px circle (30px from top) */}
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
      <div className="place-circle" />
      <div className="place-label">{data.name}</div>
    </div>
  );
});

PlaceNode.displayName = 'PlaceNode';

export default PlaceNode;
