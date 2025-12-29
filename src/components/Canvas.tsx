import React, { useCallback, useState, useRef, useEffect } from 'react';
import type { Node, Edge, Connection } from 'reactflow';
import ReactFlow, {
  addEdge,
  useNodesState,
  useEdgesState,
  Background,
  Controls,
  MiniMap,
  useReactFlow,
} from 'reactflow';
import 'reactflow/dist/style.css';
import PlaceNode from './nodes/PlaceNode';
import TransitionNode from './nodes/TransitionNode';
import type { PlaceData, TransitionData } from '../types';
import {
  getNextPlaceName,
  getNextTransitionName,
} from '../types';
import './Canvas.css';

const nodeTypes = {
  place: PlaceNode,
  transition: TransitionNode,
};

interface CanvasProps {
  onNodeSelect?: (nodeId: string) => void;
  onEdgeSelect?: (edgeId: string) => void;
}

const Canvas: React.FC<CanvasProps> = ({ onNodeSelect, onEdgeSelect }) => {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [addMode, setAddMode] = useState<'place' | 'transition' | null>(null);
  const { project } = useReactFlow();
  const canvasRef = useRef<HTMLDivElement>(null);

  // Add a new place node
  const handleAddPlace = useCallback(
    (event: React.MouseEvent) => {
      if (addMode !== 'place') return;

      // Use the project function to convert screen coordinates to canvas coordinates
      const position = project({
        x: event.clientX,
        y: event.clientY,
      });

      const newPlace: Node<PlaceData> = {
        id: `place-${Date.now()}`,
        type: 'place',
        position,
        data: {
          id: `place-${Date.now()}`,
          name: getNextPlaceName(),
          type: 'float',
          tokens: [],
          isConstant: false,
        },
      };

      setNodes((nds) => [...nds, newPlace]);
      setAddMode(null);
    },
    [addMode, project]
  );

  // Add a new transition node
  const handleAddTransition = useCallback(
    (event: React.MouseEvent) => {
      if (addMode !== 'transition') return;

      // Use the project function to convert screen coordinates to canvas coordinates
      const position = project({
        x: event.clientX,
        y: event.clientY,
      });

      const newTransition: Node<TransitionData> = {
        id: `transition-${Date.now()}`,
        type: 'transition',
        position,
        data: {
          id: `transition-${Date.now()}`,
          name: getNextTransitionName(),
          delay: 0,
          isAsync: false,
          tags: [],
        },
      };

      setNodes((nds) => [...nds, newTransition]);
      setAddMode(null);
    },
    [addMode, project]
  );

  // Handle keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'p' || e.key === 'P') {
        setAddMode(addMode === 'place' ? null : 'place');
      } else if (e.key === 't' || e.key === 'T') {
        setAddMode(addMode === 'transition' ? null : 'transition');
      } else if (e.key === 'Escape') {
        setAddMode(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [addMode]);

  // Handle canvas pane click
  const handlePaneClick = (event: React.MouseEvent) => {
    if (addMode === 'place') {
      handleAddPlace(event);
    } else if (addMode === 'transition') {
      handleAddTransition(event);
    }
  };

  // Handle node selection
  const handleNodeClick = (_e: React.MouseEvent, node: Node) => {
    onNodeSelect?.(node.id);
  };

  // Handle edge selection
  const handleEdgeClick = (_e: React.MouseEvent, edge: Edge) => {
    onEdgeSelect?.(edge.id);
  };

  // Handle new connections
  const onConnect = useCallback(
    (connection: Connection) => {
      setEdges((eds) =>
        addEdge(
          {
            ...connection,
            id: `edge-${Date.now()}`,
            data: { id: `edge-${Date.now()}`, priority: 1 } as any,
          },
          eds
        )
      );
    },
    [setEdges]
  );

  return (
    <div className="canvas-container" ref={canvasRef}>
      <div className="mode-indicator">
        {addMode === 'place' && '🔴 Place mode - Click to add'}
        {addMode === 'transition' && '🟩 Transition mode - Click to add'}
        {!addMode && '⚪ Normal mode'}
      </div>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        nodeTypes={nodeTypes}
        nodeOrigin={[0.5, 0.5]}
        snapGrid={[20, 20]}
        snapToGrid
        onPaneClick={handlePaneClick}
        onNodeClick={handleNodeClick}
        onEdgeClick={handleEdgeClick}
      >
        <Background />
        <Controls />
        <MiniMap />
      </ReactFlow>
    </div>
  );
};

export default Canvas;
