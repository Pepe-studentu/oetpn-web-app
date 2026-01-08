import React, { useState, useEffect, useRef } from 'react';
import type { Guard, Condition, Activation } from '../../models/guards';
import { createDefaultGuard } from '../../models/guards';
import type { InputPlaceInfo } from '../../utils/conditionTopologyValidator';
import ConditionBuilder from './ConditionBuilder';
import ActivationsList, { type ActivationsListRef } from './ActivationsList';
import './GuardEditor.css';

interface GuardEditorProps {
  guard: Guard | null;
  onSave: (guard: Guard) => void;
  onSaveAsCopy?: (guard: Guard) => void;
  onCancel: () => void;
  inputCount: number;
  outputCount: number;
  transitionId: string;
  inputPlaces: InputPlaceInfo[];
}

// Helper to create a new guard with default values based on inputCount
function createNewGuard(inputCount: number): Guard {
  return createDefaultGuard(inputCount);
}

const GuardEditor: React.FC<GuardEditorProps> = ({
  guard,
  onSave,
  onSaveAsCopy,
  onCancel,
  inputCount,
  outputCount,
  inputPlaces,
}) => {
  const [editedGuard, setEditedGuard] = useState<Guard>(
    guard || createNewGuard(inputCount)
  );
  const [pendingSave, setPendingSave] = useState(false);

  // Ref to ActivationsList for auto-save functionality
  const activationsListRef = useRef<ActivationsListRef>(null);

  // Save guard after state updates when pendingSave is true
  useEffect(() => {
    if (pendingSave) {
      // Check validation with the updated guard state
      const conditionValid =
        editedGuard.condition.ast !== null &&
        editedGuard.condition.text.trim() !== '';
      const activationsValid = editedGuard.activations.length > 0;

      if (conditionValid && activationsValid) {
        onSave(editedGuard);
        setPendingSave(false);
      } else {
        // Show error to user
        const errors: string[] = [];
        if (!conditionValid) errors.push('• Condition is empty or invalid');
        if (!activationsValid) errors.push('• At least one activation is required');

        alert('Cannot save guard:\n\n' + errors.join('\n'));
        setPendingSave(false);
      }
    }
  }, [pendingSave, editedGuard, onSave]);

  // Reset state when guard prop changes
  useEffect(() => {
    setEditedGuard(guard || createNewGuard(inputCount));
    // Note: Don't reset validation states here - let child components re-validate
  }, [guard, inputCount]);

  const handleDescriptionChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setEditedGuard({
      ...editedGuard,
      description: e.target.value,
    });
  };

  const handleConditionChange = (condition: Condition) => {
    setEditedGuard({
      ...editedGuard,
      condition,
    });
  };

  const handleActivationsChange = (activations: Activation[]) => {
    setEditedGuard({
      ...editedGuard,
      activations,
    });
  };

  const handleSave = () => {
    // Try to save any open activation (validates it)
    if (activationsListRef.current) {
      const activationSaved = activationsListRef.current.saveOpenActivation();
      if (!activationSaved) {
        // Activation has validation errors, don't proceed
        // Errors are displayed in ActivationBuilder
        return;
      }
    }

    // Mark that we want to save after state updates
    setPendingSave(true);
  };

  const handleSaveAsCopy = () => {
    // Try to save any open activation (validates it)
    if (activationsListRef.current) {
      const activationSaved = activationsListRef.current.saveOpenActivation();
      if (!activationSaved) {
        // Activation has validation errors, don't proceed
        return;
      }
    }

    // Validate guard
    const conditionValid =
      editedGuard.condition.ast !== null &&
      editedGuard.condition.text.trim() !== '';
    const activationsValid = editedGuard.activations.length > 0;

    if (conditionValid && activationsValid && onSaveAsCopy) {
      // Create a copy with a new ID
      const guardCopy: Guard = {
        ...editedGuard,
        id: `guard-${Date.now()}-${Math.random()}`,
      };
      onSaveAsCopy(guardCopy);
    } else {
      // Show error to user
      const errors: string[] = [];
      if (!conditionValid) errors.push('• Condition is empty or invalid');
      if (!activationsValid) errors.push('• At least one activation is required');

      alert('Cannot save guard:\n\n' + errors.join('\n'));
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onCancel();
    }
  };

  return (
    <div className="guard-editor-overlay" onKeyDown={handleKeyDown}>
      <div className="guard-editor-modal" onClick={(e) => e.stopPropagation()}>
        <div className="guard-editor-header">
          <h3>{guard ? 'Edit Guard' : 'Add Guard'}</h3>
          <button
            type="button"
            className="close-btn"
            onClick={onCancel}
            aria-label="Close"
          >
            ×
          </button>
        </div>

        <div className="guard-editor-content">
          {/* Description */}
          <div className="form-section">
            <label htmlFor="guard-description">Description (optional):</label>
            <input
              id="guard-description"
              type="text"
              placeholder="e.g., Default: move tokens when place has tokens"
              value={editedGuard.description || ''}
              onChange={handleDescriptionChange}
            />
          </div>

          {/* Condition */}
          <div className="form-section">
            <h4>Condition (IF):</h4>
            <ConditionBuilder
              condition={editedGuard.condition}
              onChange={handleConditionChange}
              inputPlaces={inputPlaces}
              autoFocus={!guard}
            />
          </div>

          {/* Activations */}
          <div className="form-section">
            <h4>Activations (THEN):</h4>
            <ActivationsList
              ref={activationsListRef}
              activations={editedGuard.activations}
              onChange={handleActivationsChange}
              inputCount={inputCount}
              outputCount={outputCount}
              inputPlaces={inputPlaces}
            />
          </div>
        </div>

        <div className="guard-editor-footer">
          <button type="button" className="cancel-btn" onClick={onCancel}>
            Cancel
          </button>
          {guard && onSaveAsCopy && (
            <button
              type="button"
              className="save-copy-btn"
              onClick={handleSaveAsCopy}
            >
              Save a Copy
            </button>
          )}
          <button
            type="button"
            className="save-btn"
            onClick={handleSave}
          >
            Save Guard
          </button>
        </div>
      </div>
    </div>
  );
};

export default GuardEditor;
