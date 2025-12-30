import { memo } from 'react';
import { Handle, Position } from 'reactflow';
import type { NodeProps } from 'reactflow';
import type { PlaceData } from '../../types';
import './PlaceNode.css';

const PlaceNode = memo(({ data, selected }: NodeProps<PlaceData>) => {
  return (
    <div className={`place-node ${selected ? 'selected' : ''}`}>
      {/* Handles positioned at center of circle - invisible but functional */}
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
      <div className="place-circle" />
      <div className="place-label">{data.name}</div>
    </div>
  );
});

PlaceNode.displayName = 'PlaceNode';

export default PlaceNode;
