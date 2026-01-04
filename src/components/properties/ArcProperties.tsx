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
  // Local state for curvature slider
  const [localCurvature, setLocalCurvature] = useState(edge.data?.curvature || 0);

  // Sync local state when edge changes (e.g., from undo/redo)
  useEffect(() => {
    setLocalPriority(String(edge.data?.priority || 1));
    setLocalCurvature(edge.data?.curvature || 0);
  }, [edge.data?.priority, edge.data?.curvature]);

  const handlePriorityBlur = () => {
    const newPriority = parseInt(localPriority) || 1;
    if (newPriority !== edge.data?.priority) {
      onUpdate(edge.id, { priority: newPriority });
    }
  };

  const handleCurvatureRelease = () => {
    if (localCurvature !== edge.data?.curvature) {
      onUpdate(edge.id, { curvature: localCurvature });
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

      {/* Curvature Slider */}
      <div className="property-field">
        <label>Curvature:</label>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <input
            type="range"
            min="-200"
            max="200"
            value={localCurvature}
            onChange={(e) => {
              const val = Number(e.target.value);
              setLocalCurvature(val);
            }}
            onMouseUp={handleCurvatureRelease}
            onTouchEnd={handleCurvatureRelease}
            style={{ flex: 1 }}
          />
          <input
            type="number"
            min="-200"
            max="200"
            value={localCurvature}
            onChange={(e) => {
              const val = Number(e.target.value);
              setLocalCurvature(val);
            }}
            onBlur={handleCurvatureRelease}
            style={{ width: '60px' }}
          />
        </div>
        <small style={{ color: '#666', fontSize: '0.85em' }}>
          Adjust curve bend (0 = straight, negative/positive = curve direction)
        </small>
      </div>
    </div>
  );
};

export default ArcProperties;
