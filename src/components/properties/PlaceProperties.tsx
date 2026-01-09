import React, { useState, useEffect } from 'react';
import type { Node } from 'reactflow';
import type { PlaceData, RandomizerConfig } from '../../types';
import TokenList from './TokenList';
import RandomizerConfigDialog from './RandomizerConfigDialog';
import './PlaceProperties.css';

interface PlacePropertiesProps {
  node: Node<PlaceData>;
  onUpdate: (nodeId: string, data: Partial<PlaceData>) => void;
}

const PlaceProperties: React.FC<PlacePropertiesProps> = ({ node, onUpdate }) => {
  // Local state for text inputs (only saved on blur)
  const [localName, setLocalName] = useState(node.data.name);
  const [localCapacity, setLocalCapacity] = useState<string>(
    node.data.capacity !== undefined ? String(node.data.capacity) : ''
  );
  const [randomizerDialogOpen, setRandomizerDialogOpen] = useState(false);

  // Sync local state when node changes (e.g., from undo/redo)
  useEffect(() => {
    setLocalName(node.data.name);
    setLocalCapacity(node.data.capacity !== undefined ? String(node.data.capacity) : '');
  }, [node.data.name, node.data.capacity]);

  const handleChange = (field: keyof PlaceData, value: any) => {
    // If type changes, clear tokens and randomizer config to avoid type mismatches
    if (field === 'type' && value !== node.data.type) {
      onUpdate(node.id, {
        [field]: value,
        tokens: [],
        initialTokens: [],
        isRandom: false,
        randomizerConfig: null
      });
    }
    // If constant is checked, clear random state
    else if (field === 'isConstant' && value === true) {
      onUpdate(node.id, {
        isConstant: true,
        isRandom: false,
        randomizerConfig: null
      });
    }
    // If random is checked, clear constant state
    else if (field === 'isRandom' && value === true) {
      onUpdate(node.id, {
        isRandom: true,
        isConstant: false
      });
    }
    else {
      onUpdate(node.id, { [field]: value });
    }
  };

  const handleNameBlur = () => {
    if (localName !== node.data.name) {
      onUpdate(node.id, { name: localName });
    }
  };

  const handleCapacityBlur = () => {
    const newCapacity = localCapacity ? parseInt(localCapacity) : undefined;
    // Validate: capacity must be >= current token count
    if (newCapacity !== undefined && newCapacity < node.data.tokens.length) {
      alert(`Capacity must be at least ${node.data.tokens.length} (current token count)`);
      setLocalCapacity(node.data.capacity !== undefined ? String(node.data.capacity) : '');
      return;
    }
    if (newCapacity !== node.data.capacity) {
      onUpdate(node.id, { capacity: newCapacity });
    }
  };

  const handleRandomizerSave = (config: RandomizerConfig) => {
    onUpdate(node.id, { randomizerConfig: config });
  };

  return (
    <div className="property-section">
      <h3>Place: {node.data.name}</h3>

      {/* Name Input */}
      <div className="property-field-inline">
        <label>Name:</label>
        <input
          type="text"
          value={localName}
          onChange={(e) => setLocalName(e.target.value)}
          onBlur={handleNameBlur}
        />
      </div>

      {/* Type Dropdown */}
      <div className="property-field-inline">
        <label>Type:</label>
        <select
          value={node.data.type}
          onChange={(e) => handleChange('type', e.target.value as PlaceData['type'])}
        >
          <option value="integer">Integer</option>
          <option value="float">Float</option>
          <option value="string">String</option>
          <option value="boolean">Boolean</option>
          <option value="car">Car</option>
          <option value="fuzzy">Fuzzy (placeholder)</option>
        </select>
      </div>

      {/* Capacity */}
      <div className="property-field-inline">
        <label>Capacity:</label>
        <input
          type="number"
          min={node.data.tokens.length}
          value={localCapacity}
          placeholder="Unlimited"
          onChange={(e) => setLocalCapacity(e.target.value)}
          onBlur={handleCapacityBlur}
        />
      </div>
      {node.data.capacity !== undefined && (
        <small className="capacity-hint">
          {node.data.tokens.length}/{node.data.capacity} used
        </small>
      )}

      {/* Constant Checkbox */}
      <div className="property-field checkbox">
        <label>
          <input
            type="checkbox"
            checked={node.data.isConstant}
            onChange={(e) => handleChange('isConstant', e.target.checked)}
          />
          Constant
        </label>
      </div>

      {/* Random Place Checkbox */}
      <div className="property-field checkbox">
        <label>
          <input
            type="checkbox"
            checked={node.data.isRandom}
            disabled={node.data.isConstant}
            onChange={(e) => handleChange('isRandom', e.target.checked)}
          />
          Random Place
        </label>
      </div>

      {/* Configure Randomizer Button */}
      {node.data.isRandom && !node.data.isConstant && (
        <div className="property-field">
          <button
            onClick={() => setRandomizerDialogOpen(true)}
            disabled={node.data.type === 'string' || node.data.type === 'fuzzy'}
            style={{ width: '100%', padding: '8px' }}
          >
            Configure Randomizer...
          </button>
          {node.data.randomizerConfig && (
            <small style={{ color: '#666', marginTop: '4px', display: 'block' }}>
              Randomizer configured for {node.data.type} type
            </small>
          )}
        </div>
      )}

      {/* Token List */}
      <div className="property-field">
        <label>Tokens (Current):</label>
        <TokenList
          tokens={node.data.tokens}
          placeType={node.data.type}
          onChange={(tokens) => handleChange('tokens', tokens)}
          capacity={node.data.capacity}
        />
      </div>

      {/* Initial Token List */}
      <div className="property-field">
        <label>Initial Tokens:</label>
        <small className="initial-tokens-hint">
          These tokens will be restored when simulation resets
        </small>
        <div className="initial-tokens">
          <TokenList
            tokens={node.data.initialTokens}
            placeType={node.data.type}
            onChange={(tokens) => handleChange('initialTokens', tokens)}
            capacity={node.data.capacity}
          />
        </div>
      </div>

      {/* Randomizer Config Dialog */}
      <RandomizerConfigDialog
        open={randomizerDialogOpen}
        onClose={() => setRandomizerDialogOpen(false)}
        place={node.data}
        onSave={handleRandomizerSave}
      />
    </div>
  );
};

export default PlaceProperties;
