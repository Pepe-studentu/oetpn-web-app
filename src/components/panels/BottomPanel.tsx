import React, { useRef, useEffect, useState, useMemo, useCallback } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import type { LogEntry } from '../../engine/types';
import './BottomPanel.css';

interface BottomPanelProps {
  logs: LogEntry[];
  currentTick: number;
  onToggleCollapse?: () => void;
}

const ROW_HEIGHT = 28; // Height of each log entry in pixels

const BottomPanel: React.FC<BottomPanelProps> = ({ logs, currentTick, onToggleCollapse }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [filterText, setFilterText] = useState('');

  const formatDetails = useCallback((details: any) => {
    if (details === null || details === undefined) return '';
    if (typeof details === 'string') return details;
    try {
      return JSON.stringify(details);
    } catch (_err) {
      return String(details);
    }
  }, []);

  // Filter logs by text matching against formatted log message
  const filteredLogs = useMemo(() => {
    const terms = filterText
      .split(';')
      .map(term => term.trim().toLowerCase())
      .filter(term => term.length > 0);

    if (terms.length === 0) return logs;

    return logs.filter((log) => {
      // Create the formatted message string that matches what's displayed
      // Include level, category, tick, and message for searching
      const formattedMessage = `tick ${log.tick} ${log.level} ${log.category} ${log.message}`.toLowerCase();
      return terms.some(term => formattedMessage.includes(term));
    });
  }, [logs, filterText]);

  // Use virtualizer for efficient rendering
  const virtualizer = useVirtualizer({
    count: filteredLogs.length,
    getScrollElement: () => scrollContainerRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 10,
  });

  // Auto-scroll to bottom when new logs arrive
  useEffect(() => {
    if (scrollContainerRef.current && filteredLogs.length > 0) {
      virtualizer.measure();
      // Scroll to bottom
      const scrollHeight = scrollContainerRef.current.scrollHeight;
      scrollContainerRef.current.scrollTop = scrollHeight;
    }
  }, [filteredLogs.length, virtualizer]);

  const virtualItems = virtualizer.getVirtualItems();
  const totalSize = virtualizer.getTotalSize();

  const handleExport = useCallback(() => {
    if (filteredLogs.length === 0) return;

    const lines = filteredLogs.map((log) => {
      const detailsText = log.details !== undefined ? ` | details=${formatDetails(log.details)}` : '';
      const levelPart = log.level === 'info' ? '' : ` ${log.level.toUpperCase()}`;
      return `[Tick ${log.tick}]${levelPart} - ${log.message}${detailsText}`;
    });

    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    link.href = url;
    link.download = `simulation-logs-${timestamp}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  }, [filteredLogs, formatDetails]);

  return (
    <div className="bottom-panel">
      <div className="panel-header">
        <div className="header-left">
          <span>Simulation Logs</span>
          {currentTick > 0 && (
            <span style={{ fontSize: '11px', color: '#666', marginLeft: '12px' }}>
              ({filteredLogs.length}{filterText ? `/${logs.length}` : ''} entries)
            </span>
          )}
        </div>
        <div className="header-right">
          <input
            type="text"
            placeholder="Filter logs (use ; for OR)..."
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            className="filter-input"
            title="Filter by tick, level, category, or message text. Use ';' to match any term"
          />
          <button
            onClick={handleExport}
            className="export-button"
            disabled={filteredLogs.length === 0}
            title="Export the filtered logs as a text file"
          >
            Export TXT
          </button>
          {onToggleCollapse && (
            <button
              onClick={onToggleCollapse}
              className="hide-button"
              title="Hide bottom panel"
            >
              ▼ Hide
            </button>
          )}
        </div>
      </div>
      <div 
        ref={scrollContainerRef}
        className="panel-content" 
        style={{
          fontFamily: '"Courier New", monospace',
          fontSize: '12px',
          flex: 1,
          overflow: 'auto',
          display: 'flex',
          flexDirection: 'column',
          height: containerRef.current ? containerRef.current.offsetHeight - 50 : 200,
        }}
      >
        {filteredLogs.length === 0 ? (
          <p style={{ color: '#999', padding: '8px' }}>
            {filterText ? 'No logs match the filter' : 'Simulation logs will appear here when you run the simulation'}
          </p>
        ) : (
          <div
            style={{
              height: `${totalSize}px`,
              width: '100%',
              position: 'relative',
            }}
          >
            {virtualItems.map((virtualItem) => (
              <div
                key={virtualItem.key}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: '100%',
                  height: `${virtualItem.size}px`,
                  transform: `translateY(${virtualItem.start}px)`,
                }}
              >
                {(() => {
                  const log = filteredLogs[virtualItem.index];
                  const detailsText = log.details !== undefined ? formatDetails(log.details) : '';
                  return (
                    <div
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
                        boxSizing: 'border-box',
                        height: '100%',
                        overflow: 'hidden',
                      }}
                    >
                      <span style={{ color: '#1976d2', fontWeight: 'bold', marginRight: '4px' }}>
                        [Tick {log.tick}]
                      </span>
                      <span>{log.message}</span>
                      {detailsText && (
                        <span style={{ color: '#999', marginLeft: '8px', fontSize: '11px' }}>
                          {detailsText}
                        </span>
                      )}
                    </div>
                  );
                })()}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default BottomPanel;
