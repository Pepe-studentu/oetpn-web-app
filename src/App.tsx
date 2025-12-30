import { ReactFlowProvider } from 'reactflow';
import { useState, useRef, useCallback, useEffect } from 'react';
import type { Node, Edge } from 'reactflow';
import Canvas from './components/Canvas';
import type { CanvasRef } from './components/Canvas';
import TopPanel from './components/panels/TopPanel';
import RightPanel from './components/panels/RightPanel';
import BottomPanel from './components/panels/BottomPanel';
import type { SelectedElement, PlaceData, TransitionData, ArcData } from './types';
import './App.css';

function App() {
  const [bottomHeight, setBottomHeight] = useState(15); // percentage
  const [topCollapsed, setTopCollapsed] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const isDraggingRef = useRef(false);
  const canvasRef = useRef<CanvasRef>(null);
  const [selectedElement, setSelectedElement] = useState<SelectedElement>({
    type: null,
    id: null,
  });
  const [nodes, setNodes] = useState<Node[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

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

  const handleNodeSelect = useCallback((nodeId: string) => {
    const nodes = canvasRef.current?.getNodes();
    const node = nodes?.find(n => n.id === nodeId);
    if (node) {
      setSelectedElement({ type: node.type as 'place' | 'transition', id: nodeId });
    }
  }, []);

  const handleEdgeSelect = useCallback((edgeId: string) => {
    setSelectedElement({ type: 'arc', id: edgeId });
  }, []);

  const handleUpdateNode = useCallback((nodeId: string, data: Partial<PlaceData | TransitionData>) => {
    canvasRef.current?.updateNodeData(nodeId, data);
  }, []);

  const handleUpdateEdge = useCallback((edgeId: string, data: Partial<ArcData>) => {
    canvasRef.current?.updateEdgeData(edgeId, data);
  }, []);

  // Sync nodes and edges from Canvas
  const handleNodesUpdate = useCallback((newNodes: Node[]) => {
    setNodes(newNodes);
    // Update history status
    if (canvasRef.current) {
      setCanUndo(canvasRef.current.canUndo);
      setCanRedo(canvasRef.current.canRedo);
    }
  }, []);

  const handleEdgesUpdate = useCallback((newEdges: Edge[]) => {
    setEdges(newEdges);
  }, []);

  // Undo/Redo handlers
  const handleUndo = useCallback(() => {
    canvasRef.current?.undo();
  }, []);

  const handleRedo = useCallback(() => {
    canvasRef.current?.redo();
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
            <TopPanel
              onToggleCollapse={() => setTopCollapsed(true)}
              onUndo={handleUndo}
              onRedo={handleRedo}
              canUndo={canUndo}
              canRedo={canRedo}
            />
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
            <Canvas
              ref={canvasRef}
              onNodeSelect={handleNodeSelect}
              onEdgeSelect={handleEdgeSelect}
              onNodesUpdate={handleNodesUpdate}
              onEdgesUpdate={handleEdgesUpdate}
            />
          </div>
          <div className="right-panel-container">
            <RightPanel
              selectedElement={selectedElement}
              nodes={nodes}
              edges={edges}
              onUpdateNode={handleUpdateNode}
              onUpdateEdge={handleUpdateEdge}
            />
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
