import React from 'react';
import './TopPanel.css';

interface TopPanelProps {
  onToggleCollapse?: () => void;
}

const TopPanel: React.FC<TopPanelProps> = ({ onToggleCollapse }) => {
  return (
    <div className="top-panel">
      <div className="panel-content">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <p style={{ margin: 0 }}>Simulation controls and mode selection will go here</p>
          {onToggleCollapse && (
            <button
              onClick={onToggleCollapse}
              style={{
                background: 'none',
                border: '1px solid #ccc',
                padding: '4px 8px',
                cursor: 'pointer',
                fontSize: '11px',
                borderRadius: '3px'
              }}
            >
              ▲ Hide
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default TopPanel;
