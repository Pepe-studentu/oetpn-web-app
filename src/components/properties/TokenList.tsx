import React, { useState } from 'react';
import type { Token, PlaceData } from '../../types';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCarSide, faBusSide, faTruckMedical, faTaxi } from '@fortawesome/free-solid-svg-icons';
import TokenEditor from './TokenEditor';
import './TokenList.css';

interface TokenListProps {
  tokens: Token[];
  placeType: PlaceData['type'];
  onChange: (tokens: Token[]) => void;
  capacity?: number;
}

// Component to render car tokens with icons and colors
function CarTokenDisplay({ token }: { token: Extract<Token, { type: 'car' }> }) {
  const car = token.value;
  let icon;
  
  if (car.isPriority) {
    icon = faTruckMedical;
  } else if (car.isBus) {
    icon = faBusSide;
  } else if (car.isTaxi) {
    icon = faTaxi;
  } else {
    icon = faCarSide;
  }
  
  const targetsStr = car.targets.filter(t => t.trim()).join(', ');
  
  return (
    <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
      <FontAwesomeIcon icon={icon} style={{ color: car.color, fontSize: '14px' }} />
      <span>{car.model}{targetsStr ? ': ' + targetsStr : ''}</span>
    </span>
  );
}

// Helper function to format token for display
function formatToken(token: Token): string {
  switch (token.type) {
    case 'car': {
      const car = token.value;
      // Format targets (destinations)
      const targetsStr = car.targets.filter(t => t.trim()).join(', ');
      return `${car.model}${targetsStr ? ': ' + targetsStr : ''}`;
    }
    case 'integer':
    case 'float':
    case 'string':
    case 'boolean':
      return token.value.toString();
    case 'fuzzy':
      return 'Fuzzy token';
    default:
      return 'Unknown token';
  }
}

// Helper function to create empty token based on place type
function createEmptyToken(type: PlaceData['type']): Token {
  switch (type) {
    case 'integer':
      return { type: 'integer', value: 0 };
    case 'float':
      return { type: 'float', value: 0.0 };
    case 'string':
      return { type: 'string', value: '' };
    case 'boolean':
      return { type: 'boolean', value: false };
    case 'car':
      return {
        type: 'car',
        value: {
          model: '',
          color: '#FF0000',
          targets: [],
          isBus: false,
          isTaxi: false,
          isPriority: false,
        },
      };
    case 'fuzzy':
      return { type: 'fuzzy', value: null };
    default:
      return { type: 'integer', value: 0 };
  }
}

const TokenList: React.FC<TokenListProps> = ({ tokens, placeType, onChange, capacity }) => {
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [showAddDialog, setShowAddDialog] = useState(false);

  const handleDelete = (index: number) => {
    onChange(tokens.filter((_, i) => i !== index));
  };

  const handleEdit = (index: number, newToken: Token) => {
    const updated = [...tokens];
    updated[index] = newToken;
    onChange(updated);
    setEditingIndex(null);
  };

  const handleAdd = (newToken: Token) => {
    // Check capacity before adding
    if (capacity !== undefined && tokens.length >= capacity) {
      alert(`Cannot add token: capacity limit of ${capacity} reached`);
      setShowAddDialog(false);
      return;
    }
    onChange([...tokens, newToken]);
    setShowAddDialog(false);
  };

  const canAddToken = capacity === undefined || tokens.length < capacity;

  // If we're editing or adding, show the editor in full panel mode
  if (editingIndex !== null) {
    return (
      <div className="token-list">
        <div className="token-editor-full">
          <TokenEditor
            token={tokens[editingIndex]}
            placeType={placeType}
            onSave={(t) => handleEdit(editingIndex, t)}
            onCancel={() => setEditingIndex(null)}
          />
        </div>
      </div>
    );
  }

  if (showAddDialog) {
    return (
      <div className="token-list">
        <div className="token-editor-full">
          <TokenEditor
            token={createEmptyToken(placeType)}
            placeType={placeType}
            onSave={handleAdd}
            onCancel={() => setShowAddDialog(false)}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="token-list">
      <div className="token-items">
        {tokens.map((token, index) => (
          <div key={index} className="token-item">
            <span className="token-display">
              {token.type === 'car' ? (
                <CarTokenDisplay token={token as Extract<Token, { type: 'car' }>} />
              ) : (
                formatToken(token)
              )}
            </span>
            <div className="token-actions">
              <button
                className="edit-btn"
                onClick={() => setEditingIndex(index)}
              >
                Edit
              </button>
              <button
                className="delete-btn"
                onClick={() => handleDelete(index)}
              >
                Delete
              </button>
            </div>
          </div>
        ))}
        {tokens.length === 0 && (
          <p className="empty-message">No tokens</p>
        )}
      </div>

      <button
        className="add-token-btn"
        onClick={() => setShowAddDialog(true)}
        disabled={!canAddToken}
      >
        + Add Token
      </button>
    </div>
  );
};

export default TokenList;
