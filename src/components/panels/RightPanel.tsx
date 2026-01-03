import React from 'react';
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
}

const RightPanel: React.FC<RightPanelProps> = ({
  selectedElement,
  nodes,
  edges,
  onUpdateNode,
  onUpdateEdge,
}) => {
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
