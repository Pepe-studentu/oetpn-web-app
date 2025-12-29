import { ReactFlowProvider } from 'reactflow';
import { useState, useRef, useCallback, useEffect } from 'react';
import Canvas from './components/Canvas';
import TopPanel from './components/panels/TopPanel';
import RightPanel from './components/panels/RightPanel';
import BottomPanel from './components/panels/BottomPanel';
import './App.css';

function App() {
  const [bottomHeight, setBottomHeight] = useState(15); // percentage
  const [topCollapsed, setTopCollapsed] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const isDraggingRef = useRef(false);

  const handleMouseDown = useCallback(() => {
    isDraggingRef.current = true;
  }, []);

  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (!isDraggingRef.current || !containerRef.current) return;

    const containerRect = containerRef.current.getBoundingClientRect();
    const containerHeight = containerRect.height;
    const mouseY = e.clientY - containerRect.top;

    // Calculate bottom panel height as percentage from bottom
    const newBottomHeight = ((containerHeight - mouseY) / containerHeight) * 100;

    // Clamp between 10% and 40%
    const clampedHeight = Math.max(10, Math.min(40, newBottomHeight));
    setBottomHeight(clampedHeight);
  }, []);

  const handleMouseUp = useCallback(() => {
    isDraggingRef.current = false;
  }, []);

  // Add global mouse listeners
  useEffect(() => {
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [handleMouseMove, handleMouseUp]);

  const topHeight = topCollapsed ? 0 : 15;
  const middleHeight = 100 - topHeight - bottomHeight;

  return (
    <ReactFlowProvider>
      <div
        className="app-grid"
        ref={containerRef}
        style={{
          gridTemplateRows: `${topHeight}% ${middleHeight}% ${bottomHeight}%`,
        }}
      >
        {/* Top Panel - Collapsible */}
        {!topCollapsed && (
          <div className="top-panel-container">
            <TopPanel onToggleCollapse={() => setTopCollapsed(true)} />
          </div>
        )}

        {/* Collapsed top panel indicator */}
        {topCollapsed && (
          <div className="top-panel-collapsed" onClick={() => setTopCollapsed(false)}>
            ▼ Show Controls
          </div>
        )}

        {/* Main content: Canvas + Right Panel */}
        <div className="main-content">
          <div className="canvas-container">
            <Canvas />
          </div>
          <div className="right-panel-container">
            <RightPanel />
          </div>
        </div>

        {/* Resize Handle */}
        <div
          className="resize-handle horizontal"
          onMouseDown={handleMouseDown}
        />

        {/* Bottom Panel */}
        <div className="bottom-panel-container">
          <BottomPanel />
        </div>
      </div>
    </ReactFlowProvider>
  );
}

export default App;
