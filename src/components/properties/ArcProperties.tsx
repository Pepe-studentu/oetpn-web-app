import React from 'react';
import type { Edge } from 'reactflow';
import type { ArcData } from '../../types';
import './ArcProperties.css';

interface ArcPropertiesProps {
  edge: Edge<ArcData>;
  nodes: any[];
  onUpdate: (edgeId: string, data: Partial<ArcData>) => void;
}

const ArcProperties: React.FC<ArcPropertiesProps> = ({ edge, nodes, onUpdate }) => {
  const handleChange = (field: keyof ArcData, value: any) => {
    onUpdate(edge.id, { [field]: value });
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
          value={edge.data?.priority || 1}
          onChange={(e) => handleChange('priority', parseInt(e.target.value) || 1)}
        />
      </div>
    </div>
  );
};

export default ArcProperties;
