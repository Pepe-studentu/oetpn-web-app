import React, { useRef, useEffect } from 'react';
import type { LogEntry } from '../../engine/types';
import './BottomPanel.css';

interface BottomPanelProps {
  logs: LogEntry[];
  currentTick: number;
}

const BottomPanel: React.FC<BottomPanelProps> = ({ logs, currentTick }) => {
  const logEndRef = useRef<HTMLDivElement>(null);

  console.log('[BottomPanel] Received logs:', logs.length, 'entries', logs);

  // Auto-scroll to bottom when new logs arrive
  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs.length]);

  return (
    <div className="bottom-panel">
      <div className="panel-header">
        <span>Simulation Logs</span>
        {currentTick > 0 && (
          <span style={{ fontSize: '11px', color: '#666', marginLeft: '12px' }}>
            ({logs.length} entries)
          </span>
        )}
      </div>
      <div className="panel-content" style={{
        overflowY: 'auto',
        fontFamily: '"Courier New", monospace',
        fontSize: '12px'
      }}>
        {logs.length === 0 ? (
          <p style={{ color: '#999', padding: '8px' }}>
            Simulation logs will appear here when you run the simulation
          </p>
        ) : (
          logs.map((log, idx) => (
            <div
              key={idx}
              style={{
                padding: '4px 8px',
                borderBottom: '1px solid #eee',
                backgroundColor:
                  log.level === 'error'
                    ? '#ffebee'
                    : log.level === 'warning'
                    ? '#fff3e0'
                    : 'transparent',
                color:
                  log.level === 'error'
                    ? '#c62828'
                    : log.level === 'warning'
                    ? '#ef6c00'
                    : '#333',
              }}
            >
              <span style={{ color: '#1976d2', fontWeight: 'bold', marginRight: '8px' }}>
                [Tick {log.tick}]
              </span>
              <span style={{ color: '#666', marginRight: '8px' }}>
                {log.category}:
              </span>
              <span>{log.message}</span>
              {log.details && (
                <span style={{ color: '#999', marginLeft: '8px', fontSize: '11px' }}>
                  {JSON.stringify(log.details)}
                </span>
              )}
            </div>
          ))
        )}
        <div ref={logEndRef} />
      </div>
    </div>
  );
};

export default BottomPanel;
