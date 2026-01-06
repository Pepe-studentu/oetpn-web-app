import React, { useState } from 'react';
import type { Token, PlaceData } from '../../types';
import CarTokenEditor from './CarTokenEditor';
import './TokenEditor.css';

interface TokenEditorProps {
  token: Token;
  placeType: PlaceData['type'];
  onSave: (token: Token) => void;
  onCancel: () => void;
}

const TokenEditor: React.FC<TokenEditorProps> = ({ token, placeType, onSave, onCancel }) => {
  // Guard against undefined token (shouldn't happen but protects against parent bugs)
  if (!token) {
    return <div className="error-message">Error: No token provided</div>;
  }

  const [editedToken, setEditedToken] = useState<Token>(token);
  const [floatInputValue, setFloatInputValue] = useState<string>(
    token.type === 'float' ? String(token.value) : ''
  );

  const handleSave = () => {
    onSave(editedToken);
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSave();
    } else if (e.key === 'Escape') {
      onCancel();
    }
  };

  const renderEditor = () => {
    switch (placeType) {
      case 'integer':
        return (
          <input
            type="text"
            value={(editedToken as Extract<Token, { type: 'integer' }>).value}
            onChange={(e) => {
              const val = e.target.value;
              if (val === '' || val === '-') {
                setEditedToken({ type: 'integer', value: 0 });
              } else {
                const parsed = parseInt(val);
                if (!isNaN(parsed)) {
                  setEditedToken({ type: 'integer', value: parsed });
                }
              }
            }}
            onKeyDown={handleKeyPress}
            autoFocus
          />
        );

      case 'float':
        return (
          <input
            type="text"
            value={floatInputValue}
            onChange={(e) => {
              const val = e.target.value;
              // Allow empty, negative sign, decimal point, and valid float patterns
              if (val === '' || val === '-' || val === '.' || val === '-.' || /^-?\d*\.?\d*$/.test(val)) {
                setFloatInputValue(val);
                // Parse and update the token value
                if (val === '' || val === '-' || val === '.' || val === '-.') {
                  setEditedToken({ type: 'float', value: 0 });
                } else {
                  const parsed = parseFloat(val);
                  if (!isNaN(parsed)) {
                    setEditedToken({ type: 'float', value: parsed });
                  }
                }
              }
            }}
            onKeyDown={handleKeyPress}
            autoFocus
          />
        );

      case 'string':
        return (
          <input
            type="text"
            value={(editedToken as Extract<Token, { type: 'string' }>).value}
            onChange={(e) =>
              setEditedToken({
                type: 'string',
                value: e.target.value,
              })
            }
            onKeyDown={handleKeyPress}
            autoFocus
          />
        );

      case 'boolean':
        return (
          <label className="boolean-editor">
            <input
              type="checkbox"
              checked={(editedToken as Extract<Token, { type: 'boolean' }>).value}
              onChange={(e) =>
                setEditedToken({
                  type: 'boolean',
                  value: e.target.checked,
                })
              }
            />
            {(editedToken as Extract<Token, { type: 'boolean' }>).value
              ? 'True'
              : 'False'}
          </label>
        );

      case 'car':
        return (
          <CarTokenEditor
            token={editedToken as Extract<Token, { type: 'car' }>}
            onChange={setEditedToken}
          />
        );

      case 'fuzzy':
        return <div className="fuzzy-placeholder">Fuzzy editing not implemented</div>;

      default:
        return <div>Unknown token type</div>;
    }
  };

  return (
    <div className="token-editor">
      <div className="editor-content">{renderEditor()}</div>
      <div className="editor-actions">
        <button className="save-btn" onClick={handleSave}>
          Save
        </button>
        <button className="cancel-btn" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
};

export default TokenEditor;
