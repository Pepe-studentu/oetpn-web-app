import React from 'react';
import './RightPanel.css';

const RightPanel: React.FC = () => {
  return (
    <div className="right-panel">
      <div className="panel-header">Properties</div>
      <div className="panel-content">
        {/* Placeholder for properties */}
        <p>Selected object properties will appear here</p>
      </div>
    </div>
  );
};

export default RightPanel;
