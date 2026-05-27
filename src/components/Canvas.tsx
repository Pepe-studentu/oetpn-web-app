import React, { useCallback, useState, useRef, useEffect, forwardRef, useImperativeHandle } from 'react';
import type { Node, Edge, Connection, DefaultEdgeOptions } from 'reactflow';
import ReactFlow, {
  addEdge,
  useNodesState,
  useEdgesState,
  Background,
  Controls,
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
  syncPlaceCounter,
  syncTransitionCounter,
} from '../types';
import { isValidConnection, getNextPriority } from '../utils/connectionUtils';
import CursorPreview from './CursorPreview';
import { useHistory } from '../hooks/useHistory';
import type { PredictionState } from '../engine/types';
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
};

export interface CanvasRef {
  updateNodeData: (nodeId: string, data: Partial<PlaceData | TransitionData>) => void;
  updateEdgeData: (edgeId: string, data: Partial<ArcData>) => void;
  updateAllPlaces: (places: PlaceData[]) => void; // Batch update for simulation
  getNodes: () => Node[];
  getEdges: () => Edge[];
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  clearHistory: () => void;
  loadNet: (nodes: Node[], edges: Edge[]) => void;
  getAnchorNodeId: () => string | null;
  setAnchorNodeId: (nodeId: string | null) => void;
}

interface CanvasProps {
  onNodeSelect?: (nodeId: string | null) => void;
  onEdgeSelect?: (edgeId: string | null) => void;
  onNodesUpdate?: (nodes: Node[]) => void;
  onEdgesUpdate?: (edges: Edge[]) => void;
  onAnchorChange?: (anchorNodeId: string | null) => void;
  highlightData?: PredictionState | null;
  isPlaying?: boolean;
  showPriorityBadges?: boolean;
}

const Canvas = forwardRef<CanvasRef, CanvasProps>(
  ({ onNodeSelect, onEdgeSelect, onNodesUpdate, onEdgesUpdate, onAnchorChange, highlightData, isPlaying = false, showPriorityBadges = true }, ref) => {
  // History management
  const {
    state: historyState,
    setState: updateHistory,
    undo,
    redo,
    canUndo,
    canRedo,
    clearHistory,
  } = useHistory<{ nodes: Node[]; edges: Edge[] }>({ nodes: [], edges: [] });

  const [nodes, setNodes, onNodesChangeRaw] = useNodesState(historyState.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(historyState.edges);

  // Use React Flow's onNodesChange directly
  const onNodesChange = onNodesChangeRaw;

  const [addMode, setAddMode] = useState<'place' | 'transition' | null>(null);
  const [connectionMode, setConnectionMode] = useState(false);
  const [sourceNodeId, setSourceNodeId] = useState<string | null>(null);
  const [anchorNodeId, setAnchorNodeId] = useState<string | null>(null);
  const [clipboard, setClipboard] = useState<{ nodes: Node[]; edges: Edge[] }>({
    nodes: [],
    edges: [],
  });
  const { screenToFlowPosition } = useReactFlow();
  const canvasRef = useRef<HTMLDivElement>(null);
  const [cursorPosition, setCursorPosition] = useState<{ x: number; y: number } | null>(null);
  const [isHoveringNode, setIsHoveringNode] = useState(false);
  const rafRef = useRef<number | null>(null);
  const dragStartPosition = useRef<{ x: number; y: number } | null>(null);
  const dragNodeIdRef = useRef<string | null>(null);
  const shouldSaveDragHistoryRef = useRef(false);
  const previousSelectionSizeRef = useRef<number>(0);

  // History-aware setters
  const setNodesWithHistory = useCallback((newNodes: Node[] | ((prev: Node[]) => Node[])) => {
    const resolvedNodes = typeof newNodes === 'function' ? newNodes(nodes) : newNodes;
    setNodes(resolvedNodes);
    updateHistory({ nodes: resolvedNodes, edges });
  }, [nodes, edges, updateHistory, setNodes]);

  const setEdgesWithHistory = useCallback((newEdges: Edge[] | ((prev: Edge[]) => Edge[])) => {
    const resolvedEdges = typeof newEdges === 'function' ? newEdges(edges) : newEdges;
    setEdges(resolvedEdges);
    updateHistory({ nodes, edges: resolvedEdges });
  }, [nodes, edges, updateHistory, setEdges]);

  // Atomic setter for both nodes and edges (single history entry)
  const setBothWithHistory = useCallback((
    newNodes: Node[] | ((prev: Node[]) => Node[]),
    newEdges: Edge[] | ((prev: Edge[]) => Edge[])
  ) => {
    const resolvedNodes = typeof newNodes === 'function' ? newNodes(nodes) : newNodes;
    const resolvedEdges = typeof newEdges === 'function' ? newEdges(edges) : newEdges;
    setNodes(resolvedNodes);
    setEdges(resolvedEdges);
    updateHistory({ nodes: resolvedNodes, edges: resolvedEdges });
  }, [nodes, edges, updateHistory, setNodes, setEdges]);

  // Sync history state to ReactFlow
  useEffect(() => {
    setNodes(historyState.nodes);
    setEdges(historyState.edges);
  }, [historyState, setNodes, setEdges]);

  // Sync name counters after history changes
  useEffect(() => {
    const places = nodes.filter(n => n.type === 'place');
    const transitions = nodes.filter(n => n.type === 'transition');

    const maxPlace = Math.max(0, ...places.map(n =>
      parseInt(n.data.name.replace('p', '')) || 0
    ));
    const maxTransition = Math.max(0, ...transitions.map(n =>
      parseInt(n.data.name.replace('t', '')) || 0
    ));

    syncPlaceCounter(maxPlace);
    syncTransitionCounter(maxTransition);
  }, [nodes]);

  // Notify parent when nodes or edges change
  useEffect(() => {
    onNodesUpdate?.(nodes);
  }, [nodes, onNodesUpdate]);

  useEffect(() => {
    onEdgesUpdate?.(edges);
  }, [edges, onEdgesUpdate]);

  // Notify parent when anchor changes
  useEffect(() => {
    onAnchorChange?.(anchorNodeId);
  }, [anchorNodeId, onAnchorChange]);

  // Sync React Flow's selection to App's selectedElement
  useEffect(() => {
    const selectedNodes = nodes.filter((n) => n.selected);
    const selectedEdges = edges.filter((e) => e.selected);

    // Case 1: Exactly one node selected, no edges
    if (selectedNodes.length === 1 && selectedEdges.length === 0) {
      onNodeSelect?.(selectedNodes[0].id);
    }
    // Case 2: Exactly one edge selected, no nodes
    else if (selectedEdges.length === 1 && selectedNodes.length === 0) {
      onEdgeSelect?.(selectedEdges[0].id);
    }
    // Case 3: Multiple or zero elements selected - clear RightPanel
    else {
      onNodeSelect?.(null);
    }
  }, [nodes, edges, onNodeSelect, onEdgeSelect]);

  // Expose methods to parent via ref
  useImperativeHandle(ref, () => ({
    updateNodeData: (nodeId: string, data: Partial<PlaceData | TransitionData>) => {
      setNodesWithHistory((nds) =>
        nds.map((node) => {
          if (node.id !== nodeId) return node;

          const newData = { ...node.data, ...data };

          // Sync count with tokens.length for place nodes
          if (node.type === 'place' && 'tokens' in newData) {
            (newData as PlaceData).count = (newData as PlaceData).tokens.length;
          }

          return { ...node, data: newData };
        })
      );
    },
    updateEdgeData: (edgeId: string, data: Partial<ArcData>) => {
      setEdgesWithHistory((eds) =>
        eds.map((edge) =>
          edge.id === edgeId
            ? { ...edge, data: { ...edge.data, ...data } }
            : edge
        )
      );
    },
    // Batch update all places at once (single history entry) - for simulation
    updateAllPlaces: (places: PlaceData[]) => {
      setNodesWithHistory((nds) =>
        nds.map((node) => {
          if (node.type !== 'place') return node;

          const newPlaceData = places.find((p) => p.id === node.id);
          if (!newPlaceData) return node;

          // Ensure count is synced with tokens
          const data = {
            ...newPlaceData,
            count: newPlaceData.tokens.length,
          };

          return { ...node, data };
        })
      );
    },
    getNodes: () => nodes,
    getEdges: () => edges,
    undo,
    redo,
    canUndo,
    canRedo,
    clearHistory,
    loadNet: (newNodes: Node[], newEdges: Edge[]) => {
      // Clear history first
      clearHistory();
      // Set nodes and edges
      setNodes(newNodes);
      setEdges(newEdges);
      // Initialize history with loaded state
      updateHistory({ nodes: newNodes, edges: newEdges });
    },
    getAnchorNodeId: () => anchorNodeId,
    setAnchorNodeId: (nodeId: string | null) => setAnchorNodeId(nodeId),
  }), [nodes, edges, setNodesWithHistory, setEdgesWithHistory, undo, redo, canUndo, canRedo, clearHistory, setNodes, setEdges, updateHistory, anchorNodeId]);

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
      .map((edge, index) => {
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
            id: `arc-${Date.now()}-${index}-${Math.random()}`,
            sourceType: (sourceNode?.type || 'place') as 'place' | 'transition',
            targetType: (targetNode?.type || 'place') as 'place' | 'transition',
          },
        };
      });

    // Add new nodes and edges, deselecting all existing nodes
    // Only pasted nodes should remain selected
    setBothWithHistory(
      (nds) => [
        // Deselect all existing nodes
        ...nds.map((n) => ({ ...n, selected: false })),
        // Add pasted nodes (already have selected: true)
        ...newNodes,
      ],
      (eds) => [
        // Deselect all existing edges
        ...eds.map((e) => ({ ...e, selected: false })),
        // Add pasted edges
        ...newEdges,
      ]
    );
  }, [clipboard, nodes, incrementName, setBothWithHistory, onNodeSelect]);

  // Auto-manage anchor: set default (rightmost) when selection changes
  useEffect(() => {
    const selectedNodes = nodes.filter(n => n.selected);
    const currentSelectionSize = selectedNodes.length;

    // Clear anchor if selection drops below 2
    if (currentSelectionSize < 2) {
      if (anchorNodeId !== null) {
        setAnchorNodeId(null);
      }
      previousSelectionSizeRef.current = currentSelectionSize;
      return;
    }

    // Only recalculate anchor if:
    // 1. Selection size increased (new elements added)
    // 2. No anchor is set yet
    // 3. Current anchor is no longer in selection
    const selectionSizeIncreased = currentSelectionSize > previousSelectionSizeRef.current;

    if (selectionSizeIncreased || !anchorNodeId || !selectedNodes.find(n => n.id === anchorNodeId)) {
      const rightmost = selectedNodes.reduce((rightmost, node) =>
        node.position.x > rightmost.position.x ? node : rightmost
      , selectedNodes[0]);
      setAnchorNodeId(rightmost.id);
    }

    previousSelectionSizeRef.current = currentSelectionSize;
  }, [nodes, anchorNodeId]);

  // Helper: Get anchor node for selection rotation/flip
  const getAnchorNode = useCallback((): Node | null => {
    const selectedNodes = nodes.filter(n => n.selected);

    // No selection at all
    if (selectedNodes.length === 0) {
      return null;
    }

    // Single element: use itself as anchor
    if (selectedNodes.length === 1) {
      return selectedNodes[0];
    }

    // Multiple elements: use anchorNodeId
    if (!anchorNodeId) {
      return null;
    }

    // Return the node matching anchor ID (or null if not found)
    const anchor = selectedNodes.find(n => n.id === anchorNodeId) || null;

    // Log anchor info for debugging
    if (anchor) {
      console.log(`[Anchor] Node: ${anchor.data.name}, Position: (${anchor.position.x.toFixed(1)}, ${anchor.position.y.toFixed(1)})`);
    }

    return anchor;
  }, [nodes, anchorNodeId]);

  // Helper: Rotate selection around anchor by specified angle (in degrees)
  const rotateSelectionAroundAnchor = useCallback((angleDeg: number) => {
    const anchor = getAnchorNode();
    if (!anchor) return; // No anchor available

    const angleRad = (angleDeg * Math.PI) / 180;
    const cos = Math.cos(angleRad);
    const sin = Math.sin(angleRad);

    setNodesWithHistory((nds) =>
      nds.map((node) => {
        if (!node.selected) return node;

        // Calculate position relative to anchor
        const relX = node.position.x - anchor.position.x;
        const relY = node.position.y - anchor.position.y;

        // Apply rotation matrix
        const newRelX = relX * cos - relY * sin;
        const newRelY = relX * sin + relY * cos;

        // Convert back to absolute position
        const newPosition = {
          x: anchor.position.x + newRelX,
          y: anchor.position.y + newRelY,
        };

        // Also rotate transitions
        if (node.type === 'transition') {
          const currentRotation = (node.data as TransitionData).rotation || 0;
          const newRotation = (currentRotation + angleDeg + 360) % 360;

          return {
            ...node,
            position: newPosition,
            data: {
              ...node.data,
              rotation: newRotation,
            },
          };
        }

        return {
          ...node,
          position: newPosition,
        };
      })
    );
  }, [getAnchorNode, setNodesWithHistory]);

  // Helper: Flip selection horizontally around anchor
  const flipSelectionAroundAnchor = useCallback(() => {
    const anchor = getAnchorNode();
    if (!anchor) return; // No anchor available

    setNodesWithHistory((nds) =>
      nds.map((node) => {
        if (!node.selected) return node;

        // Mirror x coordinate around anchor's x
        const relX = node.position.x - anchor.position.x;
        const newX = anchor.position.x - relX;

        return {
          ...node,
          position: {
            x: newX,
            y: node.position.y, // Y stays the same
          },
        };
      })
    );
  }, [getAnchorNode, setNodesWithHistory]);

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
          count: 0,
          isRandom: false,
          randomizerConfig: null,
        },
      };

      setNodesWithHistory((nds) => [...nds, newPlace]);
      // Keep mode active (don't set to null)
    },
    [addMode, screenToFlowPosition, setNodesWithHistory]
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
          externalDelay: false,
          tags: [],
          rotation: 0, // Default vertical orientation
          guards: [], // Initialize with no guards; user adds guards via UI
        },
      };

      setNodesWithHistory((nds) => [...nds, newTransition]);
      // Keep mode active (don't set to null)
    },
    [addMode, screenToFlowPosition, setNodesWithHistory]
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

      // Undo/Redo operations
      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
        // Ctrl+Z - Undo
        e.preventDefault();
        undo();
        return;
      } else if ((e.ctrlKey || e.metaKey) && (
        (e.shiftKey && e.key === 'z') ||
        (e.shiftKey && e.key === 'Z') ||
        (!e.shiftKey && e.key === 'y') ||
        (!e.shiftKey && e.key === 'Y')
      )) {
        // Ctrl+Shift+Z or Ctrl+Y - Redo
        e.preventDefault();
        redo();
        return;
      }

      // Mode toggles (P, T, C, A)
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
      } else if (e.key === 'Escape' || e.key === ' ') {
        // Escape or Space - Enter normal mode
        if (e.key === ' ') e.preventDefault();
        setAddMode(null);
        setConnectionMode(false);
        setSourceNodeId(null);
        setCursorPosition(null);
        setIsHoveringNode(false);
      }
      // Rotation and flip operations
      else if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'r' || e.key === 'R')) {
        // Ctrl+Shift+R - Rotate selection 45° counter-clockwise around anchor
        e.preventDefault();
        rotateSelectionAroundAnchor(-45);
      }
      else if ((e.ctrlKey || e.metaKey) && (e.key === 'r' || e.key === 'R')) {
        // Ctrl+R - Rotate selection 45° clockwise around anchor
        e.preventDefault();
        rotateSelectionAroundAnchor(45);
      }
      else if ((e.ctrlKey || e.metaKey) && (e.key === 'f' || e.key === 'F')) {
        // Ctrl+F - Flip selection horizontally around anchor
        e.preventDefault();
        flipSelectionAroundAnchor();
      }
      // Selection operations
      else if ((e.ctrlKey || e.metaKey) && e.key === 'a') {
        // Ctrl+A - React Flow handles select all
        e.preventDefault();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        // Delete - Remove selected nodes and their connected edges (atomic update - single history entry)
        const selectedNodeIds = nodes.filter((n) => n.selected).map((n) => n.id);
        setBothWithHistory(
          (nds) => nds.filter((n) => !n.selected),
          (eds) => eds.filter((edge) =>
            !edge.selected &&
            !selectedNodeIds.includes(edge.source) &&
            !selectedNodeIds.includes(edge.target)
          )
        );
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
  }, [addMode, connectionMode, edges, nodes, setNodesWithHistory, setBothWithHistory, handleCopy, handlePaste, undo, redo, rotateSelectionAroundAnchor, flipSelectionAroundAnchor]);

  // Handle canvas pane click
  const handlePaneClick = useCallback((event: React.MouseEvent) => {
    // React Flow handles deselection automatically
    if (addMode === 'place') {
      handleAddPlace(event);
    } else if (addMode === 'transition') {
      handleAddTransition(event);
    }
  }, [addMode, handleAddPlace, handleAddTransition]);

  // Handle node click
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
                source: sourceNodeId,
                target: node.id,
                priority,
                sourceType: (sourceNode?.type || 'place') as 'place' | 'transition',
                targetType: (targetNode?.type || 'place') as 'place' | 'transition',
                curvature: 0,
              },
              type: 'arc',
            };
            setEdgesWithHistory((eds) => [...eds, newEdge]);
            // Stay in connection mode, reset source for next arc
            setSourceNodeId(null);
          }
        }
      }
      // Normal mode: React Flow handles selection automatically
    },
    [connectionMode, sourceNodeId, nodes, edges, setEdgesWithHistory]
  );

  // Handle edge click
  const handleEdgeClick = useCallback(
    (_e: React.MouseEvent, _edge: Edge) => {
      // React Flow handles selection automatically
    },
    []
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

      setEdgesWithHistory((eds) =>
        addEdge(
          {
            ...connection,
            id: `edge-${Date.now()}`,
            data: {
              id: `edge-${Date.now()}`,
              priority: 1,
              sourceType: (sourceNode?.type || 'place') as 'place' | 'transition',
              targetType: (targetNode?.type || 'place') as 'place' | 'transition',
              curvature: 0,
            },
          },
          eds
        )
      );
    },
    [setEdgesWithHistory, nodes]
  );

  // Handle node drag start - track initial position
  const handleNodeDragStart = useCallback(
    (_event: React.MouseEvent, node: Node) => {
      dragStartPosition.current = { x: node.position.x, y: node.position.y };
      dragNodeIdRef.current = node.id;
      shouldSaveDragHistoryRef.current = false;
    },
    []
  );

  // Handle node drag stop - defer history save to let React Flow finish cleanup
  const handleNodeDragStop = useCallback(
    (_event: React.MouseEvent | PointerEvent, node: Node | undefined) => {
      // Guard against undefined node (shouldn't happen but protects against React Flow quirks)
      if (!node || !dragStartPosition.current) {
        return;
      }

      const moved =
        node.position.x !== dragStartPosition.current.x ||
        node.position.y !== dragStartPosition.current.y;

      if (moved) {
        // Mark that we should save history on next effect cycle
        shouldSaveDragHistoryRef.current = true;
      }

      dragStartPosition.current = null;
      dragNodeIdRef.current = null;
    },
    []
  );

  // Deferred history save for drag operations
  // This useEffect waits until after React Flow's drag cleanup is complete
  useEffect(() => {
    if (shouldSaveDragHistoryRef.current) {
      // Use setTimeout to defer until React Flow's event loop completes
      const timeoutId = setTimeout(() => {
        updateHistory({ nodes, edges });
        shouldSaveDragHistoryRef.current = false;
      }, 0);

      return () => clearTimeout(timeoutId);
    }
  }, [nodes, edges, updateHistory]);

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

  // Separate dragging from selection based on current mode
  const isEditMode = !addMode && !connectionMode;
  const canDrag = isEditMode;
  const canSelect = !addMode && !connectionMode;
  const containerClass = `canvas-container ${isEditMode ? 'normal-mode' : ''} ${isPlaying ? 'playing' : ''}`;

  // Add highlight state to nodes based on prediction
  const nodesWithHighlight = React.useMemo(() => {
    if (!highlightData) return nodes;
    
    return nodes.map((node) => {
      if (node.type !== 'transition') return node;
      
      let highlightState: 'fireable' | 'scheduled' | null = null;
      if (highlightData.fireableNow.includes(node.id)) {
        highlightState = 'fireable';
      } else if (highlightData.scheduledDelayed.includes(node.id)) {
        highlightState = 'scheduled';
      }
      
      if (highlightState === null) return node;
      
      return {
        ...node,
        data: {
          ...node.data,
          highlightState,
        },
      };
    });
  }, [nodes, highlightData]);

  // Add highlight state and badge visibility to edges based on prediction
  const edgesWithHighlight = React.useMemo(() => {
    return edges.map((edge) => {
      let highlightState: 'fireable' | 'scheduled' | null = null;
      if (highlightData) {
        const arcId = edge.data?.id || edge.id;
        if (highlightData.fireableArcs.includes(arcId)) {
          highlightState = 'fireable';
        } else if (highlightData.scheduledArcs.includes(arcId)) {
          highlightState = 'scheduled';
        }
      }

      return {
        ...edge,
        data: {
          ...edge.data,
          highlightState,
          showBadge: showPriorityBadges,
        },
      };
    });
  }, [edges, highlightData, showPriorityBadges]);

  return (
    <div className={containerClass} ref={canvasRef}>
      <div className="mode-indicator">{getModeText()}</div>
      <ReactFlow
        nodes={nodesWithHighlight}
        edges={edgesWithHighlight}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        defaultEdgeOptions={defaultEdgeOptions}
        nodeOrigin={[0.5, 0.5]}
        snapGrid={[20, 20]}
        snapToGrid
        nodesDraggable={canDrag}
        nodesConnectable={false}
        elementsSelectable={canSelect}
        selectionOnDrag={canSelect}
        selectionKeyCode="Shift"
        multiSelectionKeyCode="Shift"
        panOnDrag={canSelect}
        panOnScroll={true}
        zoomOnScroll={true}
        zoomOnDoubleClick={false}
        onPaneClick={handlePaneClick}
        onNodeClick={handleNodeClick}
        onEdgeClick={handleEdgeClick}
        onPointerMove={handlePointerMove}
        onNodeMouseEnter={handleNodeMouseEnter}
        onNodeMouseLeave={handleNodeMouseLeave}
        onNodeDragStart={handleNodeDragStart}
        onNodeDragStop={handleNodeDragStop}
      >
        <Background />
        <Controls />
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
