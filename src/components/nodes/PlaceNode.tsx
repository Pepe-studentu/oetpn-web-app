import { memo } from 'react';
import { Handle, Position } from 'reactflow';
import type { NodeProps } from 'reactflow';
import type { PlaceData, Token } from '../../types';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCarSide, faBusSide, faTruckMedical, faTaxi } from '@fortawesome/free-solid-svg-icons';
import './PlaceNode.css';

/**
 * Font Awesome car icon component - allows direct color control
 */
interface CarIconProps {
  color: string;
  isPriority: boolean;
  isBus: boolean;
  isTaxi: boolean;
}

const CarIcon = ({ color, isPriority, isBus, isTaxi }: CarIconProps) => {
  let icon;
  
  if (isPriority) {
    icon = faTruckMedical;
  } else if (isBus) {
    icon = faBusSide;
  } else if (isTaxi) {
    icon = faTaxi;
  } else {
    icon = faCarSide;
  }
  
  return (
    <FontAwesomeIcon
      icon={icon}
      style={{ color, fontSize: '14px' }}
    />
  );
};

// Token rendering helper
const renderTokens = (tokens: Token[], type: PlaceData['type']) => {
  if (tokens.length === 0) return null;

  // Single simple token - show value
  if (tokens.length === 1 && ['integer', 'float', 'string', 'boolean'].includes(type)) {
    return <div className="token-value">{String(tokens[0].value)}</div>;
  }

  // Car tokens - show colored SVG icons (max 4)
  if (type === 'car') {
    return (
      <div className="token-cars">
        {tokens.slice(0, 4).map((token, idx) => {
          if (token.type !== 'car') return null;
          return (
            <span key={idx} className="car-icon">
              <CarIcon
                color={token.value.color}
                isPriority={token.value.isPriority}
                isBus={token.value.isBus}
                isTaxi={token.value.isTaxi}
              />
            </span>
          );
        })}
      </div>
    );
  }

  // Multiple simple tokens - show dots (max 4)
  const dotsToShow = Math.min(4, tokens.length);
  return (
    <div className="token-dots">
      {Array.from({ length: dotsToShow }).map((_, idx) => (
        <span key={idx} className="dot" />
      ))}
    </div>
  );
};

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
        {renderTokens(data.tokens, data.type)}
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
