import React, { useState } from 'react';
import type { Node } from 'reactflow';
import type { TransitionData } from '../../types';
import './TransitionProperties.css';

interface TransitionPropertiesProps {
  node: Node<TransitionData>;
  onUpdate: (nodeId: string, data: Partial<TransitionData>) => void;
}

const TransitionProperties: React.FC<TransitionPropertiesProps> = ({ node, onUpdate }) => {
  const [newTag, setNewTag] = useState('');

  const handleChange = (field: keyof TransitionData, value: any) => {
    onUpdate(node.id, { [field]: value });
  };

  const handleAddTag = () => {
    if (newTag.trim() && !node.data.tags.includes(newTag.trim())) {
      handleChange('tags', [...node.data.tags, newTag.trim()]);
      setNewTag('');
    }
  };

  const handleRemoveTag = (tag: string) => {
    handleChange('tags', node.data.tags.filter(t => t !== tag));
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleAddTag();
    }
  };

  return (
    <div className="property-section">
      <h3>Transition: {node.data.name}</h3>

      {/* Name Input */}
      <div className="property-field-inline">
        <label>Name:</label>
        <input
          type="text"
          value={node.data.name}
          onChange={(e) => handleChange('name', e.target.value)}
        />
      </div>

      {/* Delay */}
      <div className="property-field-inline">
        <label>Delay:</label>
        <input
          type="number"
          min="0"
          value={node.data.delay}
          onChange={(e) => handleChange('delay', parseInt(e.target.value) || 0)}
        />
      </div>

      {/* Async Checkbox */}
      <div className="property-field checkbox">
        <label>
          <input
            type="checkbox"
            checked={node.data.isAsync}
            onChange={(e) => handleChange('isAsync', e.target.checked)}
          />
          Async
        </label>
      </div>

      {/* Tags */}
      <div className="property-field">
        <label>Tags:</label>
        <div className="tag-list">
          {node.data.tags.map(tag => (
            <div key={tag} className="tag-item">
              <span>{tag}</span>
              <button onClick={() => handleRemoveTag(tag)}>×</button>
            </div>
          ))}
          {node.data.tags.length === 0 && (
            <p className="empty-message">No tags</p>
          )}
        </div>
        <div className="tag-input">
          <input
            type="text"
            placeholder="Add tag..."
            value={newTag}
            onChange={(e) => setNewTag(e.target.value)}
            onKeyPress={handleKeyPress}
          />
          <button onClick={handleAddTag}>Add</button>
        </div>
      </div>
    </div>
  );
};

export default TransitionProperties;
