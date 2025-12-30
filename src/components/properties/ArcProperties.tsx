import React, { useState, useEffect } from 'react';
import type { Edge } from 'reactflow';
import type { ArcData } from '../../types';
import './ArcProperties.css';

interface ArcPropertiesProps {
  edge: Edge<ArcData>;
  nodes: any[];
  onUpdate: (edgeId: string, data: Partial<ArcData>) => void;
}

const ArcProperties: React.FC<ArcPropertiesProps> = ({ edge, nodes, onUpdate }) => {
  // Local state for priority input (only saved on blur)
  const [localPriority, setLocalPriority] = useState(String(edge.data?.priority || 1));

  // Sync local state when edge changes (e.g., from undo/redo)
  useEffect(() => {
    setLocalPriority(String(edge.data?.priority || 1));
  }, [edge.data?.priority]);

  const handlePriorityBlur = () => {
    const newPriority = parseInt(localPriority) || 1;
    if (newPriority !== edge.data?.priority) {
      onUpdate(edge.id, { priority: newPriority });
    }
  };

  // Find source and target node names
  const sourceNode = nodes.find(n => n.id === edge.source);
  const targetNode = nodes.find(n => n.id === edge.target);

  return (
    <div className="property-section">
      <h3>Arc</h3>

      {/* From (Read-only) */}
      <div className="property-field readonly">
        <label>From:</label>
        <input
          type="text"
          value={sourceNode?.data?.name || edge.source}
          readOnly
        />
      </div>

      {/* To (Read-only) */}
      <div className="property-field readonly">
        <label>To:</label>
        <input
          type="text"
          value={targetNode?.data?.name || edge.target}
          readOnly
        />
      </div>

      {/* Priority (Editable) */}
      <div className="property-field">
        <label>Priority:</label>
        <input
          type="number"
          min="1"
          value={localPriority}
          onChange={(e) => setLocalPriority(e.target.value)}
          onBlur={handlePriorityBlur}
        />
      </div>
    </div>
  );
};

export default ArcProperties;
