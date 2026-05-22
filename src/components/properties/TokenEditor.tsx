import React, { useState } from 'react';
import type { Token } from '../../types';
import { getType } from '../../mods/types';
import './TokenEditor.css';

interface TokenEditorProps {
  token: Token;
  placeType: string;
  onSave: (token: Token) => void;
  onCancel: () => void;
}

const TokenEditor: React.FC<TokenEditorProps> = ({ token, placeType, onSave, onCancel }) => {
  if (!token) {
    return <div className="error-message">Error: No token provided</div>;
  }

  const [editedToken, setEditedToken] = useState<Token>(token);
  const typeDef = getType(placeType);

  const handleSave = () => onSave(editedToken);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleSave();
    else if (e.key === 'Escape') onCancel();
  };

  const renderEditor = () => {
    if (!typeDef) {
      return <div className="error-message">Unknown token type: {placeType}</div>;
    }
    const Editor = typeDef.ValueEditor;
    if (!Editor) {
      return <div className="error-message">No editor registered for type: {placeType}</div>;
    }
    return (
      <Editor
        value={editedToken.value}
        onChange={(v: unknown) => setEditedToken({ type: placeType, value: v })}
        autoFocus
      />
    );
  };

  return (
    <div className="token-editor" onKeyDown={handleKeyDown}>
      <div className="editor-content">{renderEditor()}</div>
      <div className="editor-actions">
        <button className="save-btn" onClick={handleSave}>Save</button>
        <button className="cancel-btn" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
};

export default TokenEditor;
