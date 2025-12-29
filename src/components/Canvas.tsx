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
import ArcEdge from './edges/ArcEdge';
import type { PlaceData, TransitionData, ArcData } from '../types';
import {
  getNextPlaceName,
  getNextTransitionName,
} from '../types';
import { isValidConnection, getNextPriority } from '../utils/connectionUtils';
import './Canvas.css';

const nodeTypes = {
  place: PlaceNode,
  transition: TransitionNode,
};

const edgeTypes = {
  arc: ArcEdge,
};

const defaultEdgeOptions = {
  type: 'arc',
  markerEnd: {
    type: 'arrowclosed' as const,
    color: '#000',
  },
};

interface CanvasProps {
  onNodeSelect?: (nodeId: string) => void;
  onEdgeSelect?: (edgeId: string) => void;
}

const Canvas: React.FC<CanvasProps> = ({ onNodeSelect, onEdgeSelect }) => {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [addMode, setAddMode] = useState<'place' | 'transition' | null>(null);
  const [connectionMode, setConnectionMode] = useState(false);
  const [sourceNodeId, setSourceNodeId] = useState<string | null>(null);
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
      // Keep mode active (don't set to null)
    },
    [addMode, project, setNodes]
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
      // Keep mode active (don't set to null)
    },
    [addMode, project, setNodes]
  );

  // Handle keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'p' || e.key === 'P') {
        setAddMode(addMode === 'place' ? null : 'place');
        setConnectionMode(false);
        setSourceNodeId(null);
      } else if (e.key === 't' || e.key === 'T') {
        setAddMode(addMode === 'transition' ? null : 'transition');
        setConnectionMode(false);
        setSourceNodeId(null);
      } else if (e.key === 'c' || e.key === 'C') {
        setConnectionMode(!connectionMode);
        setAddMode(null);
        setSourceNodeId(null);
      } else if (e.key === 'Escape') {
        setAddMode(null);
        setConnectionMode(false);
        setSourceNodeId(null);
      } else if (e.key === 'Delete') {
        // Delete selected edge
        const selectedEdge = edges.find((edge) => edge.selected);
        if (selectedEdge) {
          setEdges((eds) => eds.filter((edge) => edge.id !== selectedEdge.id));
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [addMode, connectionMode, edges, setEdges]);

  // Handle canvas pane click
  const handlePaneClick = (event: React.MouseEvent) => {
    if (addMode === 'place') {
      handleAddPlace(event);
    } else if (addMode === 'transition') {
      handleAddTransition(event);
    }
  };

  // Handle node selection
  const handleNodeClick = useCallback(
    (_e: React.MouseEvent, node: Node) => {
      if (connectionMode) {
        if (!sourceNodeId) {
          // First click - store source node
          setSourceNodeId(node.id);
        } else if (sourceNodeId !== node.id) {
          // Second click - try to create arc
          if (isValidConnection(sourceNodeId, node.id, nodes)) {
            const priority = getNextPriority(node.id, edges);
            const sourceNode = nodes.find((n) => n.id === sourceNodeId);
            const targetNode = nodes.find((n) => n.id === node.id);

            console.log('Creating arc:', {
              sourceNodeId,
              targetNodeId: node.id,
              sourceNode: sourceNode ? { id: sourceNode.id, position: sourceNode.position, type: sourceNode.type } : null,
              targetNode: targetNode ? { id: targetNode.id, position: targetNode.position, type: targetNode.type } : null,
              priority,
            });

            const newEdge: Edge<ArcData> = {
              id: `edge-${sourceNodeId}-${node.id}-${Date.now()}`,
              source: sourceNodeId,
              target: node.id,
              data: {
                id: `arc-${Date.now()}`,
                priority,
                sourceType: (sourceNode?.type || 'place') as 'place' | 'transition',
                targetType: (targetNode?.type || 'place') as 'place' | 'transition',
              },
              type: 'arc',
            };
            setEdges((eds) => [...eds, newEdge]);
            // Stay in connection mode, reset source for next arc
            setSourceNodeId(null);
          }
          // If invalid, silently do nothing
        }
      } else {
        // Normal selection mode
        onNodeSelect?.(node.id);
      }
    },
    [connectionMode, sourceNodeId, nodes, edges, setEdges, onNodeSelect]
  );

  // Handle edge selection
  const handleEdgeClick = (_e: React.MouseEvent, edge: Edge) => {
    onEdgeSelect?.(edge.id);
  };

  // Handle new connections
  const onConnect = useCallback(
    (connection: Connection) => {
      const sourceNode = nodes.find((n) => n.id === connection.source);
      const targetNode = nodes.find((n) => n.id === connection.target);

      setEdges((eds) =>
        addEdge(
          {
            ...connection,
            id: `edge-${Date.now()}`,
            data: {
              id: `edge-${Date.now()}`,
              priority: 1,
              sourceType: (sourceNode?.type || 'place') as 'place' | 'transition',
              targetType: (targetNode?.type || 'place') as 'place' | 'transition',
            },
          },
          eds
        )
      );
    },
    [setEdges, nodes]
  );

  // Get mode indicator text
  const getModeText = () => {
    if (connectionMode) {
      if (!sourceNodeId) {
        return '🔗 Connection Mode - Click source node';
      }
      return '🔗 Connection Mode - Click target node';
    }
    if (addMode === 'place') {
      return '🔴 Place Mode - Click to add place';
    }
    if (addMode === 'transition') {
      return '🟩 Transition Mode - Click to add transition';
    }
    return '⚪ Normal Mode';
  };

  // Determine if nodes should be draggable (only in normal mode)
  const isNormalMode = !addMode && !connectionMode;
  const containerClass = `canvas-container ${isNormalMode ? 'normal-mode' : ''}`;

  return (
    <div className={containerClass} ref={canvasRef}>
      <div className="mode-indicator">{getModeText()}</div>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        defaultEdgeOptions={defaultEdgeOptions}
        nodeOrigin={[0.5, 0.5]}
        snapGrid={[20, 20]}
        snapToGrid
        nodesDraggable={isNormalMode}
        nodesConnectable={false}
        elementsSelectable={isNormalMode}
        panOnDrag={isNormalMode}
        panOnScroll={true}
        zoomOnScroll={true}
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
