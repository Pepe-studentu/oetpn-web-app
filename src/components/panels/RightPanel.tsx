import React, { useState } from 'react';
import type { Node, Edge } from 'reactflow';
import type { SelectedElement, PlaceData, TransitionData, ArcData } from '../../types';
import PlaceProperties from '../properties/PlaceProperties';
import TransitionProperties from '../properties/TransitionProperties';
import ArcProperties from '../properties/ArcProperties';
import './RightPanel.css';

interface RightPanelProps {
  selectedElement: SelectedElement;
  nodes: Node[];
  edges: Edge[];
  onUpdateNode: (nodeId: string, data: Partial<PlaceData | TransitionData>) => void;
  onUpdateEdge: (edgeId: string, data: Partial<ArcData>) => void;
  anchorNodeId: string | null;
  onSetAnchorNode: (nodeId: string | null) => void;
}

const RightPanel: React.FC<RightPanelProps> = ({
  selectedElement,
  nodes,
  edges,
  onUpdateNode,
  onUpdateEdge,
  anchorNodeId,
  onSetAnchorNode,
}) => {
  const [isSelectingAnchor, setIsSelectingAnchor] = useState(false);

  // Check if multiple nodes are selected
  const selectedNodes = nodes.filter(n => n.selected);
  const multipleNodesSelected = selectedNodes.length >= 2;

  // Show anchor controls if multiple nodes are selected and no single element properties
  if (!selectedElement.id && multipleNodesSelected) {
    const anchorNode = anchorNodeId ? nodes.find(n => n.id === anchorNodeId) : null;

    return (
      <div className="right-panel">
        <div className="panel-header">Selection Anchor</div>
        <div className="panel-content">
          <div style={{ padding: '12px' }}>
            <p style={{ marginBottom: '12px', fontSize: '13px', color: '#666' }}>
              {selectedNodes.length} nodes selected
            </p>

            {anchorNode && (
              <div style={{ marginBottom: '12px', padding: '8px', backgroundColor: '#f5f5f5', borderRadius: '4px' }}>
                <div style={{ fontSize: '12px', color: '#666', marginBottom: '4px' }}>Current Anchor:</div>
                <div style={{ fontSize: '14px', fontWeight: 600 }}>
                  {anchorNode.data.name}
                </div>
              </div>
            )}

            <button
              onClick={() => setIsSelectingAnchor(!isSelectingAnchor)}
              style={{
                width: '100%',
                padding: '8px 16px',
                backgroundColor: isSelectingAnchor ? '#FF9800' : '#2196F3',
                color: 'white',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer',
                fontSize: '13px',
                fontWeight: 500,
              }}
            >
              {isSelectingAnchor ? 'Cancel' : 'Set Anchor Node'}
            </button>

            {isSelectingAnchor && (
              <div style={{ marginTop: '12px' }}>
                <div style={{ fontSize: '12px', color: '#666', marginBottom: '8px' }}>
                  Select anchor from list:
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  {selectedNodes.map(node => (
                    <button
                      key={node.id}
                      onClick={() => {
                        onSetAnchorNode(node.id);
                        setIsSelectingAnchor(false);
                      }}
                      style={{
                        padding: '6px 12px',
                        backgroundColor: node.id === anchorNodeId ? '#4CAF50' : '#fff',
                        color: node.id === anchorNodeId ? '#fff' : '#333',
                        border: '1px solid #ddd',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        fontSize: '12px',
                        textAlign: 'left',
                      }}
                    >
                      {node.data.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (!selectedElement.id) {
    return (
      <div className="right-panel">
        <div className="panel-header">Properties</div>
        <div className="panel-content empty">
          <p>Select a node or edge to view properties</p>
        </div>
      </div>
    );
  }

  const renderProperties = () => {
    switch (selectedElement.type) {
      case 'place': {
        const placeNode = nodes.find(n => n.id === selectedElement.id) as Node<PlaceData>;
        return placeNode ? (
          <PlaceProperties node={placeNode} onUpdate={onUpdateNode} />
        ) : null;
      }

      case 'transition': {
        const transitionNode = nodes.find(n => n.id === selectedElement.id) as Node<TransitionData>;
        return transitionNode ? (
          <TransitionProperties node={transitionNode} onUpdate={onUpdateNode} edges={edges} nodes={nodes} />
        ) : null;
      }

      case 'arc': {
        const arc = edges.find(e => e.id === selectedElement.id) as Edge<ArcData>;
        return arc ? (
          <ArcProperties edge={arc} nodes={nodes} onUpdate={onUpdateEdge} />
        ) : null;
      }

      default:
        return null;
    }
  };

  return (
    <div className="right-panel">
      <div className="panel-header">Properties</div>
      <div className="panel-content">
        {renderProperties()}
      </div>
    </div>
  );
};

export default RightPanel;
