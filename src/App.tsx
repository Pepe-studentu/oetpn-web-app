import { ReactFlowProvider } from 'reactflow';
import { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import type { Node, Edge } from 'reactflow';
import Canvas from './components/Canvas';
import type { CanvasRef } from './components/Canvas';
import TopPanel from './components/panels/TopPanel';
import RightPanel from './components/panels/RightPanel';
import BottomPanel from './components/panels/BottomPanel';
import type { SelectedElement, PlaceData, TransitionData, ArcData } from './types';
import { useBroadcastChannel } from './hooks/useBroadcastChannel';
import type { NetworkMessage } from './hooks/useBroadcastChannel';
import { useSimulator } from './hooks/useSimulator';
import {
  reactFlowToPetriNet,
  petriNetToReactFlow,
  serializeNet,
  deserializeNet,
} from './utils/petriNetSerialization';
import { validatePetriNet } from './utils/petriNetValidation';
import { syncPlaceCounter, syncTransitionCounter } from './types';
import { computeFingerprint, fingerprintEquals } from './utils/fingerprint';
import { RNG } from './utils/rng';
import './App.css';

function App() {
  const [bottomHeight, setBottomHeight] = useState(15); // percentage
  const [bottomCollapsed, setBottomCollapsed] = useState(false);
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
  const [netId, setNetId] = useState<string>('');
  const [netName, setNetName] = useState<string>('Untitled Net');
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [anchorNodeId, setAnchorNodeId] = useState<string | null>(null);

  // RNG state for randomizing places
  const [useNetIdAsSeed, setUseNetIdAsSeed] = useState(false);
  const [rng, setRng] = useState<RNG>(new RNG());

  // Update RNG when seed mode or netId changes
  useEffect(() => {
    if (useNetIdAsSeed && netId) {
      setRng(new RNG(netId));
    } else {
      setRng(new RNG());
    }
  }, [useNetIdAsSeed, netId]);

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

  const handleNodeSelect = useCallback((nodeId: string | null) => {
    if (!nodeId) {
      setSelectedElement({ type: null, id: null });
      return;
    }
    const nodes = canvasRef.current?.getNodes();
    const node = nodes?.find(n => n.id === nodeId);
    if (node) {
      setSelectedElement({ type: node.type as 'place' | 'transition', id: nodeId });
    }
  }, []);

  const handleEdgeSelect = useCallback((edgeId: string | null) => {
    if (!edgeId) {
      setSelectedElement({ type: null, id: null });
      return;
    }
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
    setHasUnsavedChanges(true);
    // Update history status
    if (canvasRef.current) {
      setCanUndo(canvasRef.current.canUndo);
      setCanRedo(canvasRef.current.canRedo);
    }
  }, []);

  const handleEdgesUpdate = useCallback((newEdges: Edge[]) => {
    setEdges(newEdges);
    setHasUnsavedChanges(true);
  }, []);

  // Undo/Redo handlers
  const handleUndo = useCallback(() => {
    canvasRef.current?.undo();
  }, []);

  const handleRedo = useCallback(() => {
    canvasRef.current?.redo();
  }, []);

  // Callback ref to handle messages once simulator is ready
  const simulatorRef = useRef<any>(null);

  // Handle incoming network messages from BroadcastChannel
  // Route directly to simulator's queue - let executeTick process with FIFO semantics
  const handleNetworkMessage = useCallback((message: NetworkMessage) => {
    if (simulatorRef.current?.queueNetworkMessage) {
      simulatorRef.current.queueNetworkMessage({
        sourceNet: message.sourceNet,
        targetNet: message.targetNet,
        targetPlace: message.targetPlace,
        dataType: message.dataType,
        data: message.data,
        timestamp: message.timestamp,
      });
    }
  }, []);

  // Setup BroadcastChannel first (to get sendMessage for simulator)
  const { sendMessage, isConnected } = useBroadcastChannel({
    myNetId: netId,
    onMessageReceived: handleNetworkMessage,
  });

  // Setup Simulator with callbacks to Canvas
  const simulatorCallbacks = {
    getNodes: () => canvasRef.current?.getNodes() ?? [],
    getEdges: () => canvasRef.current?.getEdges() ?? [],
    updateAllPlaces: (places: PlaceData[]) => canvasRef.current?.updateAllPlaces(places),
  };
  const simulator = useSimulator(
    simulatorCallbacks,
    netId,
    sendMessage,
    rng
  );

  // Update simulator ref whenever it changes
  useEffect(() => {
    simulatorRef.current = simulator;
  }, [simulator]);

  // Compute current fingerprint to check if prediction is still valid
  // Include network queue so prediction invalidates when messages arrive
  const currentFingerprint = useMemo(
    () => computeFingerprint(
      nodes,
      edges,
      simulator.simulationState.executionList,
      simulator.simulationState.networkMessageQueue
    ),
    [nodes, edges, simulator.simulationState.executionList, simulator.simulationState.networkMessageQueue]
  );

  // Check if prediction is valid for current state
  const validPrediction = useMemo(() => {
    if (!simulator.prediction) return null;
    if (!fingerprintEquals(currentFingerprint, simulator.prediction.fingerprint)) {
      return null; // State changed, prediction invalid
    }
    return simulator.prediction;
  }, [simulator.prediction, currentFingerprint]);

  // Save handler
  const handleSave = useCallback(async () => {
    if (!canvasRef.current) return;

    const nodes = canvasRef.current.getNodes();
    const edges = canvasRef.current.getEdges();

    const petriNet = reactFlowToPetriNet(nodes, edges, netId, netName);

    // Validate before saving
    const errors = validatePetriNet(petriNet);
    if (errors.length > 0) {
      alert(
        `Validation failed:\n${errors.map((e) => `- ${e.message}`).join('\n')}`
      );
      return;
    }

    const json = serializeNet(petriNet);

    // Try to use File System Access API (modern browsers)
    // This allows overwriting files properly
    if ('showSaveFilePicker' in window) {
      try {
        const handle = await (window as any).showSaveFilePicker({
          suggestedName: `${netName}.oetpn.json`,
          types: [
            {
              description: 'OETPN Petri Net',
              accept: { 'application/json': ['.oetpn.json'] },
            },
          ],
        });

        const writable = await handle.createWritable();
        await writable.write(json);
        await writable.close();

        setHasUnsavedChanges(false);
        } catch (err) {
        // User cancelled or error
        if ((err as Error).name !== 'AbortError') {
          console.error('[File] Save error:', err);
        }
      }
    } else {
      // Fallback: Download file (legacy behavior)
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${netName}.oetpn.json`;
      a.click();
      URL.revokeObjectURL(url);

      setHasUnsavedChanges(false);
      }
  }, [netId, netName]);

  // Load handler
  const handleLoad = useCallback(() => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.oetpn.json';
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;

      try {
        const text = await file.text();
        const net = deserializeNet(text);

        // Validate loaded net
        const errors = validatePetriNet(net);
        if (errors.length > 0) {
          alert(
            `Invalid net file:\n${errors.map((e) => `- ${e.message}`).join('\n')}`
          );
          return;
        }

        // Convert to ReactFlow state
        const { nodes, edges } = petriNetToReactFlow(net);

        // Sync place and transition counters to avoid ID conflicts
        const placeNumbers = nodes
          .filter((n) => n.type === 'place')
          .map((n) => {
            const match = (n.data as PlaceData).name.match(/^p(\d+)$/);
            return match ? parseInt(match[1]) : 0;
          });
        const transitionNumbers = nodes
          .filter((n) => n.type === 'transition')
          .map((n) => {
            const match = (n.data as TransitionData).name.match(/^t(\d+)$/);
            return match ? parseInt(match[1]) : 0;
          });

        if (placeNumbers.length > 0) {
          syncPlaceCounter(Math.max(...placeNumbers));
        }
        if (transitionNumbers.length > 0) {
          syncTransitionCounter(Math.max(...transitionNumbers));
        }

        // Load into Canvas using loadNet method
        if (canvasRef.current) {
          canvasRef.current.loadNet(nodes, edges);
        }

        // Update App state
        setNodes(nodes);
        setEdges(edges);
        setNetId(net.netId);
        setNetName(net.name);
        setHasUnsavedChanges(false);
        setSelectedElement({ type: null, id: null });

        } catch (err) {
        alert(`Failed to load: ${(err as Error).message}`);
      }
    };
    input.click();
  }, [hasUnsavedChanges]);

  // Net config handlers
  const handleNetIdChange = useCallback((newId: string) => {
    // Only allow alphanumeric, underscores, and hyphens
    const sanitized = newId.replace(/[^a-zA-Z0-9_-]/g, '');
    setNetId(sanitized);
    setHasUnsavedChanges(true);
  }, []);

  const handleNetNameChange = useCallback((newName: string) => {
    setNetName(newName);
    setHasUnsavedChanges(true);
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

  // Add keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey) {
        // Ctrl+S: Save current net
        if (e.key === 's') {
          e.preventDefault();
          handleSave();
        }

        // Ctrl+O: Open net
        if (e.key === 'o') {
          e.preventDefault();
          handleLoad();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleSave, handleLoad]);

  // Warn before closing tab with unsaved changes
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChanges) {
        e.preventDefault();
        e.returnValue = '';
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges]);

  const topHeight = topCollapsed ? 0 : 9;
  const handleHeight = bottomCollapsed ? 0 : 0.5; // Resize handle ~4px out of ~800px viewport
  const effectiveBottomHeight = bottomCollapsed ? 4 : bottomHeight; // Keep 4% for collapsed indicator visibility
  const middleHeight = 100 - topHeight - effectiveBottomHeight - handleHeight;

  return (
    <ReactFlowProvider>
      <div
        className="app-grid"
        ref={containerRef}
        style={{
          gridTemplateRows: `${topHeight}% ${middleHeight}% ${handleHeight}% ${effectiveBottomHeight}%`,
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
              onSave={handleSave}
              onLoad={handleLoad}
              hasUnsavedChanges={hasUnsavedChanges}
              netId={netId}
              netName={netName}
              onNetIdChange={handleNetIdChange}
              onNetNameChange={handleNetNameChange}
              isConnected={isConnected}
              simulationState={simulator.simulationState}
              onSimulationStep={simulator.step}
              onSimulationReset={() => {
                if (useNetIdAsSeed && netId) {
                  setRng(new RNG(netId));
                } else {
                  setRng(new RNG());
                }
                simulator.reset();
              }}
              isPlaying={simulator.isPlaying}
              onPlay={simulator.play}
              onStop={simulator.stop}
              onTickDurationChange={simulator.setTickDuration}
              onSeedModeChange={setUseNetIdAsSeed}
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
              onAnchorChange={setAnchorNodeId}
              highlightData={validPrediction}
              isPlaying={simulator.isPlaying}
            />
          </div>
          <div className="right-panel-container">
            <RightPanel
              selectedElement={selectedElement}
              nodes={nodes}
              edges={edges}
              onUpdateNode={handleUpdateNode}
              onUpdateEdge={handleUpdateEdge}
              anchorNodeId={anchorNodeId}
              onSetAnchorNode={(nodeId) => canvasRef.current?.setAnchorNodeId(nodeId)}
            />
          </div>
        </div>

        {/* Resize Handle */}
        {!bottomCollapsed && (
          <div
            className="resize-handle horizontal"
            onMouseDown={handleMouseDown}
          />
        )}

        {/* Bottom Panel - Collapsible */}
        {!bottomCollapsed && (
          <div className="bottom-panel-container">
            <BottomPanel
              logs={simulator.logs}
              currentTick={simulator.simulationState.currentTick}
              onToggleCollapse={() => setBottomCollapsed(true)}
            />
          </div>
        )}

        {/* Collapsed bottom panel indicator */}
        {bottomCollapsed && (
          <div className="bottom-panel-collapsed" onClick={() => setBottomCollapsed(false)}>
            ▲ Show Logs
          </div>
        )}
      </div>
    </ReactFlowProvider>
  );
}

export default App;
