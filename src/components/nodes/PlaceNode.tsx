import { memo } from 'react';
import { Handle, Position } from 'reactflow';
import type { NodeProps } from 'reactflow';
import type { PlaceData } from '../../types';
import { getType } from '../../mods/types';
import './PlaceNode.css';

const PlaceNode = memo(({ data, selected }: NodeProps<PlaceData>) => {
  const typeDef = getType(data.type);
  const tokenValues = data.tokens.map((t) => t.value);
  const renderedTokens = typeDef?.renderInPlace?.(tokenValues) ?? null;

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
          pointerEvents: 'none',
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
          pointerEvents: 'none',
        }}
      />
      <div className="place-circle">
        {/* Purple tint for random places */}
        {data.isRandom && (
          <div
            style={{
              position: 'absolute',
              width: '100%',
              height: '100%',
              borderRadius: '50%',
              backgroundColor: 'rgba(156, 39, 176, 0.1)',
              pointerEvents: 'none',
              top: 0,
              left: 0,
            }}
          />
        )}
        {/* Token display inside circle */}
        {renderedTokens}
      </div>
      {/* Capacity badge */}
      {data.capacity !== undefined && (
        <div className="capacity-badge">
          {data.tokens.length}/{data.capacity}
        </div>
      )}
      {/* Dice emoji for random places */}
      {data.isRandom && (
        <div
          style={{
            position: 'absolute',
            top: '-4px',
            right: '-4px',
            fontSize: '16px',
            zIndex: 10,
            pointerEvents: 'none',
            filter: 'drop-shadow(0 1px 2px rgba(0, 0, 0, 0.3))',
          }}
        >
          🎲
        </div>
      )}
      <div className="place-label">{data.name}</div>
    </div>
  );
});

PlaceNode.displayName = 'PlaceNode';

export default PlaceNode;
