import React, { useState, useEffect, useMemo } from 'react';
import type { Node, Edge } from 'reactflow';
import type { TransitionData, PlaceData } from '../../types';
import type { OutputPlaceInfo } from '../../activations/types';
import GuardsList from './GuardsList';
import './TransitionProperties.css';

interface TransitionPropertiesProps {
  node: Node<TransitionData>;
  onUpdate: (nodeId: string, data: Partial<TransitionData>) => void;
  edges: Edge[];
  nodes: Node[];
}

const TransitionProperties: React.FC<TransitionPropertiesProps> = ({ node, onUpdate, edges, nodes }) => {
  const [newTag, setNewTag] = useState('');
  // Local state for text/number inputs (only saved on blur)
  const [localName, setLocalName] = useState(node.data.name);
  const [localDelay, setLocalDelay] = useState(String(node.data.delay));

  // Sync local state when node changes (e.g., from undo/redo)
  useEffect(() => {
    setLocalName(node.data.name);
    setLocalDelay(String(node.data.delay));
  }, [node.data.name, node.data.delay]);

  const handleChange = (field: keyof TransitionData, value: any) => {
    onUpdate(node.id, { [field]: value });
  };

  const handleNameBlur = () => {
    if (localName !== node.data.name) {
      onUpdate(node.id, { name: localName });
    }
  };

  const handleDelayBlur = () => {
    const newDelay = parseInt(localDelay) || 0;
    if (newDelay !== node.data.delay) {
      onUpdate(node.id, { delay: newDelay });
    }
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

  // Memoize input/output counts to avoid recalculation on every render
  const inputCount = useMemo(() =>
    edges.filter((e) => e.target === node.id).length,
    [node.id, edges]
  );

  const outputCount = useMemo(() =>
    edges.filter((e) => e.source === node.id).length,
    [node.id, edges]
  );

  // Memoize input places calculation to avoid recalculation on every render
  const inputPlaces = useMemo(() => {
    // Find all input arcs (edges pointing to this transition)
    const inputArcs = edges
      .filter((e) => e.target === node.id)
      .sort((a, b) => (a.data?.priority || 0) - (b.data?.priority || 0)); // Sort by priority

    const result = inputArcs.map((arc, index) => {
      const placeNode = nodes.find((n) => n.id === arc.source) as Node<PlaceData> | undefined;

      return {
        number: index + 1, // 1-based input numbering
        placeId: arc.source,
        placeName: placeNode?.data.name || 'Unknown',
        placeType: placeNode?.data.type || 'integer',
      };
    });

    return result;
  }, [node.id, edges, nodes]);

  // Memoize output places calculation to avoid recalculation on every render
  const outputPlaces = useMemo(() => {
    // Find all output arcs (edges originating from this transition)
    const outputArcs = edges
      .filter((e) => e.source === node.id)
      .sort((a, b) => (a.data?.priority || 0) - (b.data?.priority || 0)); // Sort by priority

    const result: OutputPlaceInfo[] = outputArcs.map((arc, index) => {
      const placeNode = nodes.find((n) => n.id === arc.target) as Node<PlaceData> | undefined;

      return {
        number: index + 1, // 1-based output numbering
        placeId: arc.target,
        placeName: placeNode?.data.name || 'Unknown',
        placeType: placeNode?.data.type || 'integer',
      };
    });

    return result;
  }, [node.id, edges, nodes]);

  return (
    <div className="property-section">
      <h3>Transition: {node.data.name}</h3>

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

      {/* Delay */}
      <div className="property-field-inline">
        <label>Delay:</label>
        <input
          type="text"
          value={localDelay}
          onChange={(e) => setLocalDelay(e.target.value)}
          onBlur={handleDelayBlur}
          placeholder="0"
          disabled={node.data.externalDelay}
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

      {/* External Delay Checkbox */}
      <div className="property-field checkbox">
        <label>
          <input
            type="checkbox"
            checked={node.data.externalDelay || false}
            onChange={(e) => handleChange('externalDelay', e.target.checked)}
          />
          Source delay from Input1[0]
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

      {/* Guards */}
      <div className="property-field">
        <label>Guards:</label>
        <GuardsList
          guards={node.data.guards || []}
          onChange={(guards) => handleChange('guards', guards)}
          inputCount={inputCount}
          outputCount={outputCount}
          transitionId={node.id}
          inputPlaces={inputPlaces}
          outputPlaces={outputPlaces}
        />
      </div>
    </div>
  );
};

export default TransitionProperties;
