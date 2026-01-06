import { useState, useEffect, useImperativeHandle, forwardRef, useRef } from 'react';
import type { Activation } from '../../models/guards';
import type { InputPlaceInfo } from '../../utils/conditionTopologyValidator';
import { validateActivations } from '../../utils/conditionTopologyValidator';
import ActivationBuilder from './ActivationBuilder';
import './ActivationsList.css';

interface ActivationsListProps {
  activations: Activation[];
  onChange: (activations: Activation[]) => void;
  inputCount: number;
  outputCount: number;
  inputPlaces: InputPlaceInfo[];
  onValidationChange?: (isValid: boolean) => void; // Callback to notify parent of validation status
}

export interface ActivationsListRef {
  saveOpenActivation: () => boolean; // Returns true if saved, false if validation failed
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

const ActivationsList = forwardRef<ActivationsListRef, ActivationsListProps>(({
  activations,
  onChange,
  inputCount,
  outputCount,
  inputPlaces,
  onValidationChange,
}, ref) => {
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [showAddBuilder, setShowAddBuilder] = useState(false);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);

  // Ref to the ActivationBuilder to trigger save
  const activationBuilderRef = useRef<{ triggerSave: () => boolean }>(null);
  
  // Ref to the builder container for scrolling
  const builderContainerRef = useRef<HTMLDivElement>(null);

  // Expose method to parent to save any open activation
  useImperativeHandle(ref, () => ({
    saveOpenActivation: (): boolean => {
      console.log('[ActivationsList] saveOpenActivation called');
      console.log('[ActivationsList] activationBuilderRef.current:', activationBuilderRef.current);
      console.log('[ActivationsList] editingIndex:', editingIndex);
      console.log('[ActivationsList] showAddBuilder:', showAddBuilder);
      if (activationBuilderRef.current) {
        const result = activationBuilderRef.current.triggerSave();
        console.log('[ActivationsList] triggerSave returned:', result);
        return result;
      }
      console.log('[ActivationsList] No open activation, returning true');
      return true; // No open activation = success
    },
  }));

  // Validate activations whenever they or inputPlaces change
  useEffect(() => {
    console.log('[ActivationsList] Validation check - activations.length:', activations.length);
    if (activations.length > 0) {
      const errors = validateActivations(activations, inputPlaces);
      const errorMessages = errors.map((e) => e.message);
      setValidationErrors(errorMessages);

      // Notify parent of validation status
      if (onValidationChange) {
        const isValid = errors.length === 0;
        console.log('[ActivationsList] Calling onValidationChange with:', isValid, 'errors:', errors.length);
        onValidationChange(isValid);
      }
    } else {
      setValidationErrors([]);
      if (onValidationChange) {
        console.log('[ActivationsList] No activations, calling onValidationChange with: false');
        onValidationChange(false); // No activations is invalid
      }
    }
  }, [activations, inputPlaces, onValidationChange]);

  // Scroll builder into view when it appears
  useEffect(() => {
    if ((showAddBuilder || editingIndex !== null) && builderContainerRef.current) {
      builderContainerRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [showAddBuilder, editingIndex]);

  const handleEdit = (index: number) => {
    setEditingIndex(index);
    setShowAddBuilder(false);
  };

  const handleSaveEdit = (activation: Activation) => {
    if (editingIndex !== null) {
      const newActivations = [...activations];
      newActivations[editingIndex] = activation;
      onChange(newActivations);
      setEditingIndex(null);
    }
  };

  const handleCancelEdit = () => {
    setEditingIndex(null);
  };

  const handleDelete = (index: number) => {
    // Enforce minimum 1 activation
    if (activations.length <= 1) {
      alert('Guards must have at least one activation');
      return;
    }
    const newActivations = activations.filter((_, i) => i !== index);
    onChange(newActivations);
  };

  const handleMoveUp = (index: number) => {
    if (index === 0) return;
    const newActivations = [...activations];
    [newActivations[index - 1], newActivations[index]] = [
      newActivations[index],
      newActivations[index - 1],
    ];
    onChange(newActivations);
  };

  const handleMoveDown = (index: number) => {
    if (index === activations.length - 1) return;
    const newActivations = [...activations];
    [newActivations[index], newActivations[index + 1]] = [
      newActivations[index + 1],
      newActivations[index],
    ];
    onChange(newActivations);
  };

  const handleAddActivation = () => {
    setShowAddBuilder(true);
    setEditingIndex(null);
  };

  const handleSaveNew = (activation: Activation) => {
    onChange([...activations, activation]);
    setShowAddBuilder(false);
  };

  const handleCancelNew = () => {
    setShowAddBuilder(false);
  };

  return (
    <div className="activations-list">
      <label>Activations (executed in order):</label>

      <div className="activations-items">
        {activations.map((activation, index) => (
          <div key={activation.id} className="activation-item">
            {editingIndex === index ? (
              <div ref={builderContainerRef}>
                <ActivationBuilder
                  ref={editingIndex !== null ? activationBuilderRef : null}
                  activation={activation}
                  onSave={handleSaveEdit}
                  onCancel={handleCancelEdit}
                  inputCount={inputCount}
                  outputCount={outputCount}
                  inputPlaces={inputPlaces}
                />
              </div>
            ) : (
              <>
                <div className="activation-display">
                  <span className="activation-number">{index + 1}.</span>
                  <span className="activation-text">
                    {formatActivation(activation, inputPlaces)}
                  </span>
                </div>
                <div className="activation-actions">
                  <button
                    type="button"
                    className="action-btn edit-btn"
                    onClick={() => handleEdit(index)}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="action-btn delete-btn"
                    onClick={() => handleDelete(index)}
                    disabled={activations.length <= 1}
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
                    disabled={index === activations.length - 1}
                  >
                    ↓
                  </button>
                </div>
              </>
            )}
          </div>
        ))}
      </div>

      {showAddBuilder && (
        <div className="add-activation-builder" ref={builderContainerRef}>
          <ActivationBuilder
            ref={showAddBuilder ? activationBuilderRef : null}
            activation={null}
            onSave={handleSaveNew}
            onCancel={handleCancelNew}
            inputCount={inputCount}
            outputCount={outputCount}
            inputPlaces={inputPlaces}
          />
        </div>
      )}

      {/* Validation Errors */}
      {validationErrors.length > 0 && (
        <div className="validation-errors">
          <span className="error-icon">⚠</span>
          <div>
            <strong>Activation Errors:</strong>
            <ul>
              {validationErrors.map((error, i) => (
                <li key={i}>{error}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {!showAddBuilder && editingIndex === null && (
        <button
          type="button"
          className="add-activation-btn"
          onClick={handleAddActivation}
        >
          + Add Activation
        </button>
      )}
    </div>
  );
});

export default ActivationsList;
