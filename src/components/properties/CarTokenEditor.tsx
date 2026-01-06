import React from 'react';
import type { Token, CarToken } from '../../types';
import './CarTokenEditor.css';

interface CarTokenEditorProps {
  token: Extract<Token, { type: 'car' }>;
  onChange: (token: Token) => void;
}

const CarTokenEditor: React.FC<CarTokenEditorProps> = ({ token, onChange }) => {
  const handleFieldChange = (field: keyof CarToken, value: any) => {
    onChange({
      ...token,
      value: { ...token.value, [field]: value },
    });
  };

  const handleTargetsChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const targets = e.target.value.split('\n').filter((t) => t.trim());
    handleFieldChange('targets', targets);
  };

  return (
    <div className="car-token-editor">
      <div className="field">
        <label>Model:</label>
        <input
          type="text"
          value={token.value.model}
          onChange={(e) => handleFieldChange('model', e.target.value)}
          placeholder="e.g., BMW, Bus, Taxi"
        />
      </div>

      <div className="field">
        <label>Number (Plate):</label>
        <input
          type="text"
          value={token.value.number}
          onChange={(e) => handleFieldChange('number', e.target.value)}
          placeholder="e.g., XY123"
        />
      </div>

      <div className="field">
        <label>Color:</label>
        <div className="color-input-group">
          <input
            type="color"
            value={token.value.color}
            onChange={(e) => handleFieldChange('color', e.target.value)}
          />
          <input
            type="text"
            value={token.value.color}
            onChange={(e) => handleFieldChange('color', e.target.value)}
            placeholder="#000000"
          />
        </div>
      </div>

      <div className="field">
        <label>Targets (one per line):</label>
        <textarea
          rows={3}
          value={token.value.targets.join('\n')}
          onChange={handleTargetsChange}
          onKeyDown={(e) => {
            // todo: it still is not working
            // Allow Enter to create newlines in textarea, don't propagate
            if (e.key === 'Enter') {
              e.stopPropagation();
            }
          }}
          placeholder="exit_north&#10;main_road&#10;destination"
        />
      </div>

      <div className="field checkboxes">
        <label>
          <input
            type="checkbox"
            checked={token.value.isBus}
            onChange={(e) => handleFieldChange('isBus', e.target.checked)}
          />
          Bus 🚌
        </label>
        <label>
          <input
            type="checkbox"
            checked={token.value.isTaxi}
            onChange={(e) => handleFieldChange('isTaxi', e.target.checked)}
          />
          Taxi 🚕
        </label>
        <label>
          <input
            type="checkbox"
            checked={token.value.isPriority}
            onChange={(e) => handleFieldChange('isPriority', e.target.checked)}
          />
          Priority (Police) 🚓
        </label>
      </div>
    </div>
  );
};

export default CarTokenEditor;
