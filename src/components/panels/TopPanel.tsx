import React from 'react';
import UndoIcon from '@mui/icons-material/Undo';
import RedoIcon from '@mui/icons-material/Redo';
import IconButton from '@mui/material/IconButton';
import './TopPanel.css';

interface TopPanelProps {
  onToggleCollapse?: () => void;
  onUndo?: () => void;
  onRedo?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
}

const TopPanel: React.FC<TopPanelProps> = ({
  onToggleCollapse,
  onUndo,
  onRedo,
  canUndo = false,
  canRedo = false,
}) => {
  return (
    <div className="top-panel">
      <div className="panel-content">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <IconButton
              onClick={onUndo}
              disabled={!canUndo}
              size="small"
              title="Undo (Ctrl+Z)"
            >
              <UndoIcon fontSize="small" />
            </IconButton>

            <IconButton
              onClick={onRedo}
              disabled={!canRedo}
              size="small"
              title="Redo (Ctrl+Shift+Z)"
            >
              <RedoIcon fontSize="small" />
            </IconButton>

            <span style={{ fontSize: '12px', color: '#666' }}>
              Edit Mode
            </span>
          </div>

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
