import React from 'react';
import UndoIcon from '@mui/icons-material/Undo';
import RedoIcon from '@mui/icons-material/Redo';
import SaveIcon from '@mui/icons-material/Save';
import FolderOpenIcon from '@mui/icons-material/FolderOpen';
import SkipNextIcon from '@mui/icons-material/SkipNext';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import IconButton from '@mui/material/IconButton';
import type { SimulationState } from '../../engine/types';
import './TopPanel.css';

interface TopPanelProps {
  onToggleCollapse?: () => void;
  onUndo?: () => void;
  onRedo?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  onSave?: () => void;
  onLoad?: () => void;
  hasUnsavedChanges?: boolean;
  netId: string;
  netName: string;
  onNetIdChange: (id: string) => void;
  onNetNameChange: (name: string) => void;
  isConnected?: boolean;

  // Simulation controls (simplified)
  simulationState?: SimulationState;
  onSimulationStep?: () => void;
  onSimulationReset?: () => void;
}

const TopPanel: React.FC<TopPanelProps> = ({
  onToggleCollapse,
  onUndo,
  onRedo,
  canUndo = false,
  canRedo = false,
  onSave,
  onLoad,
  hasUnsavedChanges = false,
  netId,
  netName,
  onNetIdChange,
  onNetNameChange,
  isConnected = false,
  simulationState,
  onSimulationStep,
  onSimulationReset,
}) => {
  return (
    <div className="top-panel">
      <div className="panel-content">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          {/* Left side: File operations, Undo/Redo, Simulation controls, Net config */}
          <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
            {/* File operations */}
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <IconButton onClick={onLoad} size="small" title="Load Net (Ctrl+O)">
                <FolderOpenIcon fontSize="small" />
              </IconButton>

              <IconButton onClick={onSave} size="small" title="Save Net (Ctrl+S)">
                <SaveIcon
                  fontSize="small"
                  color={hasUnsavedChanges ? 'warning' : 'inherit'}
                />
              </IconButton>
            </div>

            <span style={{ fontSize: '12px', color: '#666' }}>|</span>

            {/* Undo/Redo */}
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
            </div>

            <span style={{ fontSize: '12px', color: '#666' }}>|</span>

            {/* Simulation Controls - Simplified */}
            {simulationState && (
              <>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <IconButton
                    onClick={onSimulationStep}
                    size="small"
                    title="Step (1 tick)"
                  >
                    <SkipNextIcon fontSize="small" />
                  </IconButton>
                  <IconButton
                    onClick={onSimulationReset}
                    size="small"
                    title="Reset to Initial Marking"
                  >
                    <RestartAltIcon fontSize="small" />
                  </IconButton>

                  <span style={{ fontSize: '12px', color: '#1976d2', fontWeight: 'bold' }}>
                    Tick: {simulationState.currentTick}
                  </span>
                </div>

                <span style={{ fontSize: '12px', color: '#666' }}>|</span>
              </>
            )}


            {/* Net configuration */}
            <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                <label style={{ fontSize: '10px', color: '#666' }}>Net Name</label>
                <input
                  type="text"
                  value={netName}
                  onChange={(e) => onNetNameChange(e.target.value)}
                  style={{
                    fontSize: '13px',
                    padding: '4px 6px',
                    width: '120px',
                    border: '1px solid #ccc',
                    borderRadius: '3px',
                  }}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                <label style={{ fontSize: '10px', color: '#666' }}>
                  Net ID (for communication)
                </label>
                <input
                  type="text"
                  value={netId}
                  onChange={(e) => onNetIdChange(e.target.value)}
                  placeholder="e.g., int1, Controller"
                  style={{
                    fontSize: '13px',
                    padding: '4px 6px',
                    width: '150px',
                    border: '1px solid #ccc',
                    borderRadius: '3px',
                  }}
                />
              </div>

              {/* Connection status */}
              {netId && (
                <span
                  style={{
                    fontSize: '12px',
                    color: isConnected ? '#4caf50' : '#999',
                    marginLeft: '8px',
                  }}
                >
                  ● {isConnected ? 'connected' : 'not connected'}
                </span>
              )}
            </div>
          </div>

          {/* Right side: Collapse button */}
          {onToggleCollapse && (
            <button
              onClick={onToggleCollapse}
              style={{
                background: 'none',
                border: '1px solid #ccc',
                padding: '4px 8px',
                cursor: 'pointer',
                fontSize: '11px',
                borderRadius: '3px',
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
