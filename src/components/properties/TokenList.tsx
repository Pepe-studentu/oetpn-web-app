import React, { useState } from 'react';
import type { Token } from '../../types';
import { getType } from '../../mods/types';
import TokenEditor from './TokenEditor';
import './TokenList.css';

interface TokenListProps {
  tokens: Token[];
  placeType: string;
  onChange: (tokens: Token[]) => void;
  capacity?: number;
}

function createEmptyToken(placeType: string): Token {
  const def = getType(placeType);
  return {
    type: placeType,
    value: def ? def.createDefaultValue() : null,
  };
}

const TokenList: React.FC<TokenListProps> = ({ tokens, placeType, onChange, capacity }) => {
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [showAddDialog, setShowAddDialog] = useState(false);
  const typeDef = getType(placeType);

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
    if (capacity !== undefined && tokens.length >= capacity) {
      alert(`Cannot add token: capacity limit of ${capacity} reached`);
      setShowAddDialog(false);
      return;
    }
    onChange([...tokens, newToken]);
    setShowAddDialog(false);
  };

  const canAddToken = capacity === undefined || tokens.length < capacity;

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
              {typeDef?.renderInList
                ? typeDef.renderInList(token.value)
                : typeDef?.format
                  ? typeDef.format(token.value)
                  : String(token.value)}
            </span>
            <div className="token-actions">
              <button className="edit-btn" onClick={() => setEditingIndex(index)}>Edit</button>
              <button className="delete-btn" onClick={() => handleDelete(index)}>Delete</button>
            </div>
          </div>
        ))}
        {tokens.length === 0 && <p className="empty-message">No tokens</p>}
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
