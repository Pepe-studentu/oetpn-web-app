import React, { useCallback, useState, useRef, useEffect, forwardRef, useImperativeHandle } from 'react';
import type { Node, Edge, Connection, DefaultEdgeOptions } from 'reactflow';
import ReactFlow, {
  addEdge,
  useNodesState,
  useEdgesState,
  Background,
  Controls,
  MiniMap,
  useReactFlow,
  MarkerType,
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
import CursorPreview from './CursorPreview';
import './Canvas.css';

const nodeTypes = {
  place: PlaceNode,
  transition: TransitionNode,
};

const edgeTypes = {
  arc: ArcEdge,
};

const defaultEdgeOptions: DefaultEdgeOptions = {
  type: 'arc',
  markerEnd: {
    type: MarkerType.ArrowClosed,
  },
};

export interface CanvasRef {
  updateNodeData: (nodeId: string, data: Partial<PlaceData | TransitionData>) => void;
  updateEdgeData: (edgeId: string, data: Partial<ArcData>) => void;
  getNodes: () => Node[];
  getEdges: () => Edge[];
}

interface CanvasProps {
  onNodeSelect?: (nodeId: string) => void;
  onEdgeSelect?: (edgeId: string) => void;
  onNodesUpdate?: (nodes: Node[]) => void;
  onEdgesUpdate?: (edges: Edge[]) => void;
}

const Canvas = forwardRef<CanvasRef, CanvasProps>(
  ({ onNodeSelect, onEdgeSelect, onNodesUpdate, onEdgesUpdate }, ref) => {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [addMode, setAddMode] = useState<'place' | 'transition' | null>(null);
  const [connectionMode, setConnectionMode] = useState(false);
  const [sourceNodeId, setSourceNodeId] = useState<string | null>(null);
  const [clipboard, setClipboard] = useState<{ nodes: Node[]; edges: Edge[] }>({
    nodes: [],
    edges: [],
  });
  const { screenToFlowPosition } = useReactFlow();
  const canvasRef = useRef<HTMLDivElement>(null);
  const [cursorPosition, setCursorPosition] = useState<{ x: number; y: number } | null>(null);
  const [isHoveringNode, setIsHoveringNode] = useState(false);
  const rafRef = useRef<number | null>(null);

  // Notify parent when nodes or edges change
  useEffect(() => {
    onNodesUpdate?.(nodes);
  }, [nodes, onNodesUpdate]);

  useEffect(() => {
    onEdgesUpdate?.(edges);
  }, [edges, onEdgesUpdate]);

  // Sync selection state with parent when ReactFlow selection changes
  useEffect(() => {
    const selectedNodes = nodes.filter((n) => n.selected);
    const selectedEdges = edges.filter((e) => e.selected);

    if (selectedNodes.length === 1 && selectedEdges.length === 0) {
      // Single node selected
      onNodeSelect?.(selectedNodes[0].id);
    } else if (selectedEdges.length === 1 && selectedNodes.length === 0) {
      // Single edge selected
      onEdgeSelect?.(selectedEdges[0].id);
    }
    // If multiple or none selected, don't update (keep current selection in panel)
  }, [nodes, edges, onNodeSelect, onEdgeSelect]);

  // Expose methods to parent via ref
  useImperativeHandle(ref, () => ({
    updateNodeData: (nodeId: string, data: Partial<PlaceData | TransitionData>) => {
      setNodes((nds) =>
        nds.map((node) =>
          node.id === nodeId
            ? { ...node, data: { ...node.data, ...data } }
            : node
        )
      );
    },
    updateEdgeData: (edgeId: string, data: Partial<ArcData>) => {
      setEdges((eds) =>
        eds.map((edge) =>
          edge.id === edgeId
            ? { ...edge, data: { ...edge.data, ...data } }
            : edge
        )
      );
    },
    getNodes: () => nodes,
    getEdges: () => edges,
  }));

  // Helper: Increment name for copy/paste (P_a1 -> P_a2, P_a -> P_a1)
  const incrementName = useCallback((name: string): string => {
    const match = name.match(/^(.+?)(\d+)$/);
    if (match) {
      return `${match[1]}${parseInt(match[2]) + 1}`;
    } else {
      return `${name}1`;
    }
  }, []);

  // Helper: Copy selected nodes and edges
  const handleCopy = useCallback(() => {
    const selectedNodes = nodes.filter((n) => n.selected);
    const selectedEdges = edges.filter((e) => e.selected);
    setClipboard({ nodes: selectedNodes, edges: selectedEdges });
  }, [nodes, edges]);

  // Helper: Paste copied nodes and edges
  const handlePaste = useCallback(() => {
    if (!clipboard.nodes.length) return;

    const idMapping = new Map<string, string>();
    const offset = 100; // Paste offset in pixels

    // Clone nodes with new IDs and offset positions
    const newNodes = clipboard.nodes.map((node) => {
      const newId = `${node.type}-${Date.now()}-${Math.random()}`;
      idMapping.set(node.id, newId);

      const newData: any = {
        ...node.data,
        id: newId,
        name: incrementName(node.data.name),
      };

      // For places, clear current tokens but keep initial tokens
      if (node.type === 'place' && 'tokens' in node.data) {
        newData.tokens = [];
      }

      return {
        ...node,
        id: newId,
        position: {
          x: node.position.x + offset,
          y: node.position.y + offset,
        },
        data: newData,
        selected: true,
      };
    });

    // Clone edges that connect pasted nodes
    const newEdges = clipboard.edges
      .filter((edge) => idMapping.has(edge.source) && idMapping.has(edge.target))
      .map((edge) => {
        // Look up node types from clipboard (original nodes), not from current state
        const sourceNode = clipboard.nodes.find((n) => n.id === edge.source);
        const targetNode = clipboard.nodes.find((n) => n.id === edge.target);

        return {
          ...edge,
          id: `edge-${Date.now()}-${Math.random()}`,
          source: idMapping.get(edge.source)!,
          target: idMapping.get(edge.target)!,
          data: {
            ...edge.data,
            id: `arc-${Date.now()}`,
            sourceType: (sourceNode?.type || 'place') as 'place' | 'transition',
            targetType: (targetNode?.type || 'place') as 'place' | 'transition',
          },
        };
      });

    // Deselect existing nodes and add new ones
    setNodes((nds) => [...nds.map((n) => ({ ...n, selected: false })), ...newNodes]);
    setEdges((eds) => [...eds, ...newEdges]);

    // Select the first pasted node
    if (newNodes.length > 0) {
      onNodeSelect?.(newNodes[0].id);
    }
  }, [clipboard, nodes, incrementName, setNodes, setEdges, onNodeSelect]);

  // Add a new place node
  const handleAddPlace = useCallback(
    (event: React.MouseEvent) => {
      if (addMode !== 'place') return;

      // Use screenToFlowPosition which handles offset automatically
      const position = screenToFlowPosition({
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
          initialTokens: [],
          isConstant: false,
        },
      };

      setNodes((nds) => [...nds, newPlace]);
      // Keep mode active (don't set to null)
    },
    [addMode, screenToFlowPosition, setNodes]
  );

  // Add a new transition node
  const handleAddTransition = useCallback(
    (event: React.MouseEvent) => {
      if (addMode !== 'transition') return;

      // Use screenToFlowPosition which handles offset automatically
      const position = screenToFlowPosition({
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
          rotation: 0, // Default vertical orientation
        },
      };

      setNodes((nds) => [...nds, newTransition]);
      // Keep mode active (don't set to null)
    },
    [addMode, screenToFlowPosition, setNodes]
  );

  // Cleanup RAF on unmount
  useEffect(() => {
    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  // Handle keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore keyboard events when user is typing in an input field
      const target = e.target as HTMLElement;
      if (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable
      ) {
        return;
      }

      // Mode toggles (P, T, C)
      if ((e.key === 'p' || e.key === 'P') && !e.ctrlKey && !e.metaKey) {
        setAddMode(addMode === 'place' ? null : 'place');
        setConnectionMode(false);
        setSourceNodeId(null);
        setCursorPosition(null);
        setIsHoveringNode(false);
      } else if ((e.key === 't' || e.key === 'T') && !e.ctrlKey && !e.metaKey) {
        setAddMode(addMode === 'transition' ? null : 'transition');
        setConnectionMode(false);
        setSourceNodeId(null);
        setCursorPosition(null);
        setIsHoveringNode(false);
      } else if ((e.key === 'c' || e.key === 'C') && !e.ctrlKey && !e.metaKey) {
        setConnectionMode(!connectionMode);
        setAddMode(null);
        setSourceNodeId(null);
        setCursorPosition(null);
        setIsHoveringNode(false);
      } else if (e.key === 'Escape') {
        setAddMode(null);
        setConnectionMode(false);
        setSourceNodeId(null);
        setCursorPosition(null);
        setIsHoveringNode(false);
      }
      // Rotation operations
      else if ((e.ctrlKey || e.metaKey) && (e.key === 'r' || e.key === 'R')) {
        // Ctrl+R - Rotate selected transitions
        e.preventDefault();

        const selectedTransitions = nodes.filter(
          (n) => n.selected && n.type === 'transition'
        );

        if (selectedTransitions.length > 0) {
          setNodes((nds) =>
            nds.map((node) => {
              if (node.selected && node.type === 'transition') {
                const currentRotation = (node.data as TransitionData).rotation || 0;
                const nextRotation = (currentRotation + 45) % 360;

                return {
                  ...node,
                  data: {
                    ...node.data,
                    rotation: nextRotation,
                  },
                };
              }
              return node;
            })
          );
        }
      }
      // Selection operations
      else if ((e.ctrlKey || e.metaKey) && e.key === 'a') {
        // Ctrl+A - Select all
        e.preventDefault();
        setNodes((nds) => nds.map((n) => ({ ...n, selected: true })));
        setEdges((eds) => eds.map((edge) => ({ ...edge, selected: true })));
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        // Delete - Remove selected nodes and edges
        setNodes((nds) => nds.filter((n) => !n.selected));
        setEdges((eds) => eds.filter((edge) => !edge.selected));
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'c') {
        // Ctrl+C - Copy
        e.preventDefault();
        handleCopy();
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'v') {
        // Ctrl+V - Paste
        e.preventDefault();
        handlePaste();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [addMode, connectionMode, edges, nodes, setEdges, setNodes, handleCopy, handlePaste]);

  // Handle canvas pane click
  const handlePaneClick = useCallback((event: React.MouseEvent) => {
    if (addMode === 'place') {
      handleAddPlace(event);
    } else if (addMode === 'transition') {
      handleAddTransition(event);
    }
  }, [addMode, handleAddPlace, handleAddTransition]);

  // Handle node selection
  const handleNodeClick = useCallback(
    (_e: React.MouseEvent, node: Node) => {
      if (connectionMode) {
        if (!sourceNodeId) {
          // First click - store source node
          setSourceNodeId(node.id);
        } else if (sourceNodeId !== node.id) {
          // Second click - try to create arc
          if (isValidConnection(sourceNodeId, node.id, nodes, edges)) {
            const priority = getNextPriority(sourceNodeId, node.id, nodes, edges);
            const sourceNode = nodes.find((n) => n.id === sourceNodeId);
            const targetNode = nodes.find((n) => n.id === node.id);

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
        // Normal selection mode - let React Flow handle selection naturally
        onNodeSelect?.(node.id);
      }
    },
    [connectionMode, sourceNodeId, nodes, edges, setEdges, onNodeSelect]
  );

  // Handle edge selection
  const handleEdgeClick = useCallback(
    (_e: React.MouseEvent, edge: Edge) => {
      // Let React Flow handle selection naturally
      onEdgeSelect?.(edge.id);
    },
    [onEdgeSelect]
  );

  // Handle cursor movement for preview
  const handlePointerMove = useCallback(
    (event: React.MouseEvent) => {
      // Only track cursor in add modes or connection mode
      if (!addMode && !connectionMode) {
        setCursorPosition(null);
        return;
      }

      // Use RAF to throttle updates
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
      }

      rafRef.current = requestAnimationFrame(() => {
        const position = screenToFlowPosition({
          x: event.clientX,
          y: event.clientY,
        });
        setCursorPosition(position);
      });
    },
    [addMode, connectionMode, screenToFlowPosition]
  );

  // Handle node hover for hiding preview
  const handleNodeMouseEnter = useCallback(() => {
    setIsHoveringNode(true);
  }, []);

  const handleNodeMouseLeave = useCallback(() => {
    setIsHoveringNode(false);
  }, []);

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
        selectionOnDrag={isNormalMode}
        selectionKeyCode="Shift"
        multiSelectionKeyCode="Shift"
        panOnDrag={isNormalMode}
        panOnScroll={true}
        zoomOnScroll={true}
        onPaneClick={handlePaneClick}
        onNodeClick={handleNodeClick}
        onEdgeClick={handleEdgeClick}
        onPointerMove={handlePointerMove}
        onNodeMouseEnter={handleNodeMouseEnter}
        onNodeMouseLeave={handleNodeMouseLeave}
      >
        <Background />
        <Controls />
        <MiniMap />
        <CursorPreview
          mode={addMode}
          connectionMode={connectionMode}
          cursorPosition={cursorPosition}
          isHoveringNode={isHoveringNode}
          sourceNodeId={sourceNodeId}
          nodes={nodes}
        />
      </ReactFlow>
    </div>
  );
  }
);

Canvas.displayName = 'Canvas';

export default Canvas;
