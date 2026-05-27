import React, { useState, useEffect } from 'react';
import UndoIcon from '@mui/icons-material/Undo';
import RedoIcon from '@mui/icons-material/Redo';
import SaveIcon from '@mui/icons-material/Save';
import FolderOpenIcon from '@mui/icons-material/FolderOpen';
import SkipNextIcon from '@mui/icons-material/SkipNext';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import StopIcon from '@mui/icons-material/Stop';
import CasinoIcon from '@mui/icons-material/Casino';
import IconButton from '@mui/material/IconButton';
import Button from '@mui/material/Button';
import type { SimulationState } from '../../engine/types';
import './TopPanel.css';

/**
 * Parse a duration string like "1s", "500ms", "1.5s" to milliseconds
 */
function parseDuration(input: string): number | null {
  const trimmed = input.trim().toLowerCase();
  
  // Try parsing as milliseconds (e.g., "500ms" or just "500")
  const msMatch = trimmed.match(/^(\d+(?:\.\d+)?)\s*ms?$/);
  if (msMatch) {
    return Math.round(parseFloat(msMatch[1]));
  }
  
  // Try parsing as seconds (e.g., "1s", "1.5s")
  const sMatch = trimmed.match(/^(\d+(?:\.\d+)?)\s*s$/);
  if (sMatch) {
    return Math.round(parseFloat(sMatch[1]) * 1000);
  }
  
  // Try parsing as plain number (assume milliseconds)
  const num = parseFloat(trimmed);
  if (!isNaN(num)) {
    return Math.round(num);
  }
  
  return null;
}

/**
 * Format milliseconds to a friendly string
 */
function formatDuration(ms: number): string {
  if (ms >= 1000 && ms % 1000 === 0) {
    return `${ms / 1000}s`;
  }
  return `${ms}ms`;
}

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
  isPlaying?: boolean;
  onPlay?: () => void;
  onStop?: () => void;
  onTickDurationChange?: (ms: number) => void;

  // RNG seed configuration
  onSeedModeChange?: (useIdAsSeed: boolean) => void;

  // Priority badge visibility
  showPriorityBadges?: boolean;
  onTogglePriorityBadges?: (show: boolean) => void;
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
  isPlaying = false,
  onPlay,
  onStop,
  onTickDurationChange,
  onSeedModeChange,
  showPriorityBadges = true,
  onTogglePriorityBadges,
}) => {
  // Local state for the duration input
  const [durationInput, setDurationInput] = useState(
    simulationState ? formatDuration(simulationState.tickDuration) : '1s'
  );

  // Local state for seed mode
  const [useNetIdAsSeed, setUseNetIdAsSeed] = useState(false);

  // Sync local input when simulationState.tickDuration changes externally
  useEffect(() => {
    if (simulationState) {
      setDurationInput(formatDuration(simulationState.tickDuration));
    }
  }, [simulationState?.tickDuration]);

  const handleDurationChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setDurationInput(e.target.value);
  };

  const handleDurationBlur = () => {
    const parsed = parseDuration(durationInput);
    if (parsed !== null && parsed >= 50) {
      onTickDurationChange?.(parsed);
      setDurationInput(formatDuration(parsed));
    } else if (simulationState) {
      // Reset to current value if invalid
      setDurationInput(formatDuration(simulationState.tickDuration));
    }
  };

  const handleDurationKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      (e.target as HTMLInputElement).blur();
    }
  };

  const handleToggleSeedMode = () => {
    const newValue = !useNetIdAsSeed;
    setUseNetIdAsSeed(newValue);
    onSeedModeChange?.(newValue);
  };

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
                  {/* Play/Stop toggle button */}
                  {isPlaying ? (
                    <IconButton
                      onClick={onStop}
                      size="small"
                      title="Stop auto-play"
                      sx={{ color: '#f44336' }}
                    >
                      <StopIcon fontSize="small" />
                    </IconButton>
                  ) : (
                    <IconButton
                      onClick={onPlay}
                      size="small"
                      title="Start auto-play"
                      sx={{ color: '#4caf50' }}
                    >
                      <PlayArrowIcon fontSize="small" />
                    </IconButton>
                  )}

                  <IconButton
                    onClick={onSimulationStep}
                    size="small"
                    title="Step (1 tick)"
                    disabled={isPlaying}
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

                  {/* Period input */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginLeft: '8px' }}>
                    <label style={{ fontSize: '11px', color: '#666' }}>Period:</label>
                    <input
                      type="text"
                      value={durationInput}
                      onChange={handleDurationChange}
                      onBlur={handleDurationBlur}
                      onKeyDown={handleDurationKeyDown}
                      style={{
                        fontSize: '12px',
                        padding: '2px 4px',
                        width: '55px',
                        border: '1px solid #ccc',
                        borderRadius: '3px',
                        textAlign: 'center',
                      }}
                      title="Tick period (e.g., 1s, 500ms)"
                    />
                  </div>

                  <span style={{ fontSize: '12px', color: '#1976d2', fontWeight: 'bold', marginLeft: '8px' }}>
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
                {/* Top row: Labels */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label style={{ fontSize: '10px', color: '#666' }}>
                    Net ID (for communication)
                  </label>
                  {netId && (
                    <span
                      style={{
                        fontSize: '10px',
                        color: isConnected ? '#4caf50' : '#999',
                        marginLeft: '8px',
                      }}
                    >
                      {isConnected ? 'Connected' : 'Not connected'}
                    </span>
                  )}
                </div>

                {/* Bottom row: Input and Seed button */}
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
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
                  <Button
                    variant={useNetIdAsSeed ? 'contained' : 'outlined'}
                    size="small"
                    startIcon={<CasinoIcon />}
                    onClick={handleToggleSeedMode}
                    sx={{
                      fontSize: '11px',
                      padding: '2px 8px',
                      minWidth: 'auto',
                      textTransform: 'none',
                    }}
                    title="Use Net ID as random seed for reproducible randomization"
                  >
                    Use ID as seed
                  </Button>
                  <Button
                    variant={showPriorityBadges ? 'contained' : 'outlined'}
                    size="small"
                    onClick={() => onTogglePriorityBadges?.(!showPriorityBadges)}
                    sx={{
                      fontSize: '11px',
                      padding: '2px 8px',
                      minWidth: 'auto',
                      textTransform: 'none',
                    }}
                    title="Toggle priority badge visibility on arcs"
                  >
                    {showPriorityBadges ? '✓ Badges' : 'Badges'}
                  </Button>
                </div>
              </div>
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
