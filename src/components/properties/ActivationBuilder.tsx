import React, { useState, useImperativeHandle, forwardRef } from 'react';
import type {
  Activation,
  ActivationType,
  InputReference,
  MoveActivation,
  CopyActivation,
  ClearActivation,
  ArithmeticActivation,
} from '../../models/guards';
import type { InputPlaceInfo } from '../../utils/conditionTopologyValidator';
import InputSelector from './InputSelector';
import './ActivationBuilder.css';

interface ActivationBuilderProps {
  activation: Activation | null;
  onSave: (activation: Activation) => void;
  onCancel: () => void;
  inputCount: number;
  outputCount: number;
  inputPlaces: InputPlaceInfo[];
}

export interface ActivationBuilderRef {
  triggerSave: () => boolean; // Returns true if saved, false if validation failed
}

const ActivationBuilder = forwardRef<ActivationBuilderRef, ActivationBuilderProps>(({
  activation,
  onSave,
  onCancel,
  inputCount,
  outputCount,
  inputPlaces,
}, ref) => {
  // Check if there are any numeric input places
  const numericInputs = inputPlaces.filter(
    (p) => p.placeType === 'integer' || p.placeType === 'float'
  );
  const hasNumericInputs = numericInputs.length > 0;
  // Initialize form state from activation or defaults
  const [type, setType] = useState<ActivationType>(
    activation?.type || 'Move'
  );

  // Move/Copy state
  const [input, setInput] = useState<InputReference>(
    activation && (activation.type === 'Move' || activation.type === 'Copy')
      ? activation.input
      : { type: 'input', number: 1 }
  );

  // Add/Sub state (array of input references)
  const [inputs, setInputs] = useState<InputReference[]>(
    activation && (activation.type === 'Add' || activation.type === 'Sub')
      ? activation.inputs
      : [
          { type: 'input', number: 1, tokenIndex: 0 },
          { type: 'input', number: 1, tokenIndex: 0 },
        ]
  );

  const [errors, setErrors] = useState<string[]>([]);

  // Expose triggerSave method to parent via ref
  useImperativeHandle(ref, () => ({
    triggerSave: (): boolean => {
      console.log('[ActivationBuilder] triggerSave called');
      const result = handleSave();
      console.log('[ActivationBuilder] handleSave returned:', result);
      return result;
    },
  }));

  const handleTypeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newType = e.target.value as ActivationType;
    setType(newType);
    setErrors([]);

    // Reset inputs for arithmetic operations
    if (newType === 'Add' || newType === 'Sub') {
      setInputs([
        { type: 'input', number: 1, tokenIndex: 0 },
        { type: 'input', number: 1, tokenIndex: 0 },
      ]);
    }
  };

  const handleAddInput = () => {
    setInputs([...inputs, { type: 'input', number: 1, tokenIndex: 0 }]);
  };

  const handleRemoveInput = (index: number) => {
    if (inputs.length > 2) {
      setInputs(inputs.filter((_, i) => i !== index));
    }
  };

  const handleInputChange = (index: number, inputRef: InputReference) => {
    const newInputs = [...inputs];
    newInputs[index] = inputRef;
    setInputs(newInputs);
  };

  const handleSave = (): boolean => {
    console.log('[ActivationBuilder] handleSave called, type:', type);
    const newErrors: string[] = [];

    // Validation based on type
    if (type === 'Move' || type === 'Copy') {
      if (input.number < 1 || input.number > inputCount) {
        newErrors.push(`Input number must be between 1 and ${inputCount}`);
      }
    }

    if (type === 'Add' || type === 'Sub') {
      if (inputs.length < 2) {
        newErrors.push('Arithmetic operations require at least 2 inputs');
      }
      for (let i = 0; i < inputs.length; i++) {
        if (inputs[i].number < 1 || inputs[i].number > inputCount) {
          newErrors.push(
            `Input ${i + 1}: number must be between 1 and ${inputCount}`
          );
        }
        if (inputs[i].tokenIndex === undefined) {
          newErrors.push(`Input ${i + 1}: token index is required`);
        }
      }
    }

    if (newErrors.length > 0) {
      console.log('[ActivationBuilder] Validation errors:', newErrors);
      setErrors(newErrors);
      return false; // Validation failed
    }
    console.log('[ActivationBuilder] Validation passed, calling onSave');

    // Build activation object
    const id = activation?.id || `act-${Date.now()}-${Math.random()}`;
    let newActivation: Activation;

    switch (type) {
      case 'Move':
        newActivation = {
          id,
          type: 'Move',
          input,
        } as MoveActivation;
        break;

      case 'Copy':
        newActivation = {
          id,
          type: 'Copy',
          input,
        } as CopyActivation;
        break;

      case 'Clear':
        newActivation = {
          id,
          type: 'Clear',
        } as ClearActivation;
        break;

      case 'Add':
        newActivation = {
          id,
          type: 'Add',
          inputs,
        } as ArithmeticActivation;
        break;

      case 'Sub':
        newActivation = {
          id,
          type: 'Sub',
          inputs,
        } as ArithmeticActivation;
        break;
    }

    onSave(newActivation);
    return true; // Validation passed and saved
  };

  return (
    <div className="activation-builder">
      <h4>{activation ? 'Edit Activation' : 'Add Activation'}</h4>

      <div className="form-field">
        <label htmlFor="activation-type">Operation Type:</label>
        <select
          id="activation-type"
          value={type}
          onChange={handleTypeChange}
        >
          <option value="Move">Move</option>
          <option value="Copy">Copy</option>
          <option value="Clear">Clear</option>
          {hasNumericInputs && <option value="Add">Add</option>}
          {hasNumericInputs && <option value="Sub">Sub</option>}
        </select>
        {!hasNumericInputs && (
          <small className="hint">Add/Sub operations require numeric (integer/float) input places</small>
        )}
      </div>

      {/* Move/Copy Fields */}
      {(type === 'Move' || type === 'Copy') && (
        <>
          <div className="form-field">
            <label>Input:</label>
            <InputSelector
              inputRef={input}
              onChange={setInput}
              inputCount={inputCount}
              showTokenIndex={true}
              requireTokenIndex={false}
              inputPlaces={inputPlaces}
            />
          </div>

        </>
      )}

      {/* Clear has no fields */}
      {type === 'Clear' && (
        <div className="info-message">
          This operation clears all output places (removes all tokens).
        </div>
      )}

      {/* Add/Sub Fields */}
      {(type === 'Add' || type === 'Sub') && (
        <div className="form-field">
          <label>Inputs (numeric places only):</label>
          <div className="inputs-list">
            {inputs.map((inputRef, index) => {
              const allowedNumbers = numericInputs.map((p) => p.number);
              return (
                <div key={index} className="input-row">
                  <span className="input-label">{index + 1}.</span>
                  <InputSelector
                    inputRef={inputRef}
                    onChange={(ref) => handleInputChange(index, ref)}
                    inputCount={inputCount}
                    showTokenIndex={true}
                    requireTokenIndex={true}
                    allowedInputNumbers={allowedNumbers}
                    inputPlaces={inputPlaces}
                  />
                  {inputs.length > 2 && (
                    <button
                      type="button"
                      className="remove-btn"
                      onClick={() => handleRemoveInput(index)}
                    >
                      Remove
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          <button
            type="button"
            className="add-input-btn"
            onClick={handleAddInput}
          >
            + Add Input
          </button>
          <small>Arithmetic operations require at least 2 numeric inputs</small>
        </div>
      )}

      {/* Output info */}
      <div className="info-message">
        {type === 'Clear'
          ? 'Outputs to: All output places'
          : (type === 'Add' || type === 'Sub')
          ? 'Outputs to: Output1 (first output place)'
          : 'Outputs to: All output places (tokens are cloned to each)'}
      </div>

      {/* Validation Errors */}
      {errors.length > 0 && (
        <div className="validation-errors">
          <strong>Errors:</strong>
          <ul>
            {errors.map((error, i) => (
              <li key={i}>{error}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Action Buttons */}
      <div className="action-buttons">
        <button type="button" className="cancel-btn" onClick={onCancel}>
          Cancel
        </button>
        <button type="button" className="save-btn" onClick={handleSave}>
          Save
        </button>
      </div>
    </div>
  );
});

export default ActivationBuilder;
