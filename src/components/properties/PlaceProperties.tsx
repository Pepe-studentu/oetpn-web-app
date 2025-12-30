import React from 'react';
import type { Node } from 'reactflow';
import type { PlaceData } from '../../types';
import TokenList from './TokenList';
import './PlaceProperties.css';

interface PlacePropertiesProps {
  node: Node<PlaceData>;
  onUpdate: (nodeId: string, data: Partial<PlaceData>) => void;
}

const PlaceProperties: React.FC<PlacePropertiesProps> = ({ node, onUpdate }) => {
  const handleChange = (field: keyof PlaceData, value: any) => {
    // If type changes, clear tokens to avoid type mismatches
    if (field === 'type' && value !== node.data.type) {
      onUpdate(node.id, { [field]: value, tokens: [], initialTokens: [] });
    } else {
      onUpdate(node.id, { [field]: value });
    }
  };

  const handleCapacityChange = (value: string) => {
    const newCapacity = value ? parseInt(value) : undefined;
    // Validate: capacity must be >= current token count
    if (newCapacity !== undefined && newCapacity < node.data.tokens.length) {
      alert(`Capacity must be at least ${node.data.tokens.length} (current token count)`);
      return;
    }
    handleChange('capacity', newCapacity);
  };

  return (
    <div className="property-section">
      <h3>Place: {node.data.name}</h3>

      {/* Name Input */}
      <div className="property-field-inline">
        <label>Name:</label>
        <input
          type="text"
          value={node.data.name}
          onChange={(e) => handleChange('name', e.target.value)}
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
          value={node.data.capacity || ''}
          placeholder="Unlimited"
          onChange={(e) => handleCapacityChange(e.target.value)}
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
    </div>
  );
};

export default PlaceProperties;
