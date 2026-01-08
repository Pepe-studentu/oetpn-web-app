import React, { useState } from 'react';
import type { Guard, Activation } from '../../models/guards';
import type { InputPlaceInfo } from '../../utils/conditionTopologyValidator';
import GuardEditor from './GuardEditor';
import './GuardsList.css';

interface GuardsListProps {
  guards: Guard[];
  onChange: (guards: Guard[]) => void;
  inputCount: number;
  outputCount: number;
  transitionId: string;
  inputPlaces: InputPlaceInfo[];
}

// Helper function to format activation for display with actual place names
function formatActivation(activation: Activation, inputPlaces: InputPlaceInfo[]): string {
  // Helper to get place name by input number
  const getPlaceName = (inputNumber: number): string => {
    const place = inputPlaces.find(p => p.number === inputNumber);
    return place?.placeName || `Input${inputNumber}`;
  };

  switch (activation.type) {
    case 'Move': {
      const placeName = getPlaceName(activation.input.number);
      const idx =
        activation.input.tokenIndex !== undefined
          ? `[${activation.input.tokenIndex}]`
          : '';
      const outputTarget = activation.outputs 
        ? `Output${activation.outputs.join(', Output')}`
        : 'All outputs';
      return `Move(${placeName}${idx}) → ${outputTarget}`;
    }

    case 'Copy': {
      const placeName = getPlaceName(activation.input.number);
      const idx =
        activation.input.tokenIndex !== undefined
          ? `[${activation.input.tokenIndex}]`
          : '';
      const outputTarget = activation.outputs 
        ? `Output${activation.outputs.join(', Output')}`
        : 'All outputs';
      return `Copy(${placeName}${idx}) → ${outputTarget}`;
    }

    case 'Clear':
      return 'Clear() → All outputs';

    case 'ConsumeInput': {
      const placeName = getPlaceName(activation.input.number);
      const idx =
        activation.input.tokenIndex !== undefined
          ? `[${activation.input.tokenIndex}]`
          : '';
      return `ConsumeInput(${placeName}${idx}) → (no output)`;
    }

    case 'Add': {
      const inputs = activation.inputs
        .map((inp) => `${getPlaceName(inp.number)}[${inp.tokenIndex ?? 0}]`)
        .join(', ');
      const outputTarget = activation.outputs 
        ? `Output${activation.outputs.join(', Output')}`
        : 'Output1';
      return `Add(${inputs}) → ${outputTarget}`;
    }

    case 'Sub': {
      const inputs = activation.inputs
        .map((inp) => `${getPlaceName(inp.number)}[${inp.tokenIndex ?? 0}]`)
        .join(', ');
      const outputTarget = activation.outputs 
        ? `Output${activation.outputs.join(', Output')}`
        : 'Output1';
      return `Sub(${inputs}) → ${outputTarget}`;
    }

    case 'Multiply': {
      const inputs = activation.inputs
        .map((inp) => `${getPlaceName(inp.number)}[${inp.tokenIndex ?? 0}]`)
        .join(', ');
      const outputTarget = activation.outputs 
        ? `Output${activation.outputs.join(', Output')}`
        : 'Output1';
      return `Multiply(${inputs}) → ${outputTarget}`;
    }

    case 'SendOverNetwork': {
      const placeName = getPlaceName(activation.input.number);
      const idx =
        activation.input.tokenIndex !== undefined
          ? `[${activation.input.tokenIndex}]`
          : '';
      return `SendOverNetwork(${placeName}${idx}) → ${activation.targetNet}/${activation.targetPlace}`;
    }

    default:
      return 'Unknown activation';
  }
}

const GuardsList: React.FC<GuardsListProps> = ({
  guards,
  onChange,
  inputCount,
  outputCount,
  transitionId,
  inputPlaces,
}) => {
  const [editingGuardId, setEditingGuardId] = useState<string | null>(null);
  const [showAddDialog, setShowAddDialog] = useState(false);

  const handleEdit = (guardId: string) => {
    setEditingGuardId(guardId);
    setShowAddDialog(false);
  };

  const handleSaveEdit = (guard: Guard) => {
    const newGuards = guards.map((g) => (g.id === guard.id ? guard : g));
    onChange(newGuards);
    setEditingGuardId(null);
  };

  const handleSaveAsCopy = (guard: Guard) => {
    // Append the new guard (copy) to the list
    onChange([...guards, guard]);
    setEditingGuardId(null);
  };

  const handleCancelEdit = () => {
    setEditingGuardId(null);
  };

  const handleAddGuard = () => {
    setShowAddDialog(true);
    setEditingGuardId(null);
  };

  const handleSaveNew = (guard: Guard) => {
    onChange([...guards, guard]);
    setShowAddDialog(false);
  };

  const handleCancelNew = () => {
    setShowAddDialog(false);
  };

  const handleDelete = (guardId: string) => {
    // Don't allow deleting the last guard
    if (guards.length <= 1) {
      alert('Transitions must have at least one guard');
      return;
    }

    if (confirm('Are you sure you want to delete this guard?')) {
      const newGuards = guards.filter((g) => g.id !== guardId);
      onChange(newGuards);
    }
  };

  const handleMoveUp = (index: number) => {
    if (index === 0) return;
    const newGuards = [...guards];
    [newGuards[index - 1], newGuards[index]] = [
      newGuards[index],
      newGuards[index - 1],
    ];
    onChange(newGuards);
  };

  const handleMoveDown = (index: number) => {
    if (index === guards.length - 1) return;
    const newGuards = [...guards];
    [newGuards[index], newGuards[index + 1]] = [
      newGuards[index + 1],
      newGuards[index],
    ];
    onChange(newGuards);
  };

  const truncateText = (text: string, maxLength: number) => {
    if (text.length <= maxLength) return text;
    return text.substring(0, maxLength) + '...';
  };

  const editingGuard = editingGuardId
    ? guards.find((g) => g.id === editingGuardId) || null
    : null;

  return (
    <div className="guards-list">
      {guards.length === 0 ? (
        <div className="empty-state">
          <p>No guards defined</p>
          <button className="add-guard-btn" onClick={handleAddGuard}>
            + Add Your First Guard
          </button>
        </div>
      ) : (
        <>
          <div className="guards-items">
            {guards.map((guard, index) => (
              <div
                key={guard.id}
                className="guard-card"
              >
                <div className="guard-info">
                  {guard.description && (
                    <div className="guard-description">{guard.description}</div>
                  )}

                  <div className="guard-condition">
                    <strong>IF:</strong>{' '}
                    <code>{truncateText(guard.condition.text, 60)}</code>
                  </div>

                  <div className="guard-activations">
                    <strong>THEN:</strong>
                    <ul className="activation-list">
                      {guard.activations.map((activation) => (
                        <li key={activation.id}>
                          {formatActivation(activation, inputPlaces)}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="guard-actions">
                  <button
                    type="button"
                    className="action-btn edit-btn"
                    onClick={() => handleEdit(guard.id)}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="action-btn delete-btn"
                    onClick={() => handleDelete(guard.id)}
                    disabled={guards.length <= 1}
                  >
                    Delete
                  </button>
                  <button
                    type="button"
                    className="action-btn move-btn"
                    onClick={() => handleMoveUp(index)}
                    disabled={index === 0}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="action-btn move-btn"
                    onClick={() => handleMoveDown(index)}
                    disabled={index === guards.length - 1}
                  >
                    ↓
                  </button>
                </div>
              </div>
            ))}
          </div>

          <button className="add-guard-btn" onClick={handleAddGuard}>
            + Add Guard
          </button>
        </>
      )}

      {/* Guard Editor Modal */}
      {(editingGuard || showAddDialog) && (
        <GuardEditor
          guard={editingGuard}
          onSave={editingGuard ? handleSaveEdit : handleSaveNew}
          onSaveAsCopy={editingGuard ? handleSaveAsCopy : undefined}
          onCancel={editingGuard ? handleCancelEdit : handleCancelNew}
          inputCount={inputCount}
          outputCount={outputCount}
          transitionId={transitionId}
          inputPlaces={inputPlaces}
        />
      )}
    </div>
  );
};

export default GuardsList;
