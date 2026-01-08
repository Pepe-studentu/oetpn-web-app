import React, { useState, useImperativeHandle, forwardRef } from 'react';
import type {
  Activation,
  ActivationType,
  InputReference,
  MoveActivation,
  CopyActivation,
  ClearActivation,
  ArithmeticActivation,
  SendOverNetworkActivation,
  ConsumeInputActivation,
  SetCarTargetsActivation,
} from '../../models/guards';
import { activationRegistry } from '../../activations';
import type { InputPlaceInfo } from '../../utils/conditionTopologyValidator';
import InputSelector from './InputSelector';
import './ActivationBuilder.css';

interface ActivationBuilderProps {
  activation: Activation | null;
  onSave: (activation: Activation) => void;
  onSaveAsCopy?: (activation: Activation) => void;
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
  onSaveAsCopy,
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

  // Check for car and string input places
  const carInputs = inputPlaces.filter((p) => p.placeType === 'car');
  const stringInputs = inputPlaces.filter((p) => p.placeType === 'string');

  // Initialize form state from activation or defaults
  const [type, setType] = useState<ActivationType>(
    activation?.type || 'Move'
  );

  // Move/Copy/ConsumeInput state
  const [input, setInput] = useState<InputReference>(
    activation && (activation.type === 'Move' || activation.type === 'Copy' || activation.type === 'ConsumeInput' || activation.type === 'SendOverNetwork')
      ? activation.input
      : { type: 'input', number: 1, tokenIndex: 0 }
  );

  // SetCarTargets state
  const [carInput, setCarInput] = useState<InputReference>(
    activation && activation.type === 'SetCarTargets'
      ? activation.carInput
      : carInputs.length > 0
      ? { type: 'input', number: carInputs[0].number, tokenIndex: 0 }
      : { type: 'input', number: 1, tokenIndex: 0 }
  );
  const [stringInput, setStringInput] = useState<InputReference>(
    activation && activation.type === 'SetCarTargets'
      ? activation.stringInput
      : stringInputs.length > 0
      ? { type: 'input', number: stringInputs[0].number, tokenIndex: 0 }
      : { type: 'input', number: 1, tokenIndex: 0 }
  );

  // Output selection state for Move/Copy/Arithmetic/SetCarTargets (empty string = default behavior)
  const [outputsText, setOutputsText] = useState<string>(() => {
    if (activation) {
      if (activation.type === 'Move' || activation.type === 'Copy') {
        const outputs = (activation as MoveActivation | CopyActivation).outputs;
        return outputs ? outputs.join(', ') : '';
      }
      if (activation.type === 'Add' || activation.type === 'Sub' || activation.type === 'Multiply') {
        const outputs = (activation as ArithmeticActivation).outputs;
        return outputs ? outputs.join(', ') : '';
      }
      if (activation.type === 'SetCarTargets') {
        const outputs = (activation as SetCarTargetsActivation).outputs;
        return outputs ? outputs.join(', ') : '';
      }
    }
    return '';
  });

  // Add/Sub/Multiply state (array of input references)
  // Initialize with first numeric input(s) instead of hardcoded Input 1
  const [inputs, setInputs] = useState<InputReference[]>(
    activation && (activation.type === 'Add' || activation.type === 'Sub' || activation.type === 'Multiply')
      ? activation.inputs
      : numericInputs.length > 0
      ? [
          { type: 'input', number: numericInputs[0].number, tokenIndex: 0 },
          { type: 'input', number: numericInputs[0].number, tokenIndex: 0 },
        ]
      : [
          { type: 'input', number: 1, tokenIndex: 0 },
          { type: 'input', number: 1, tokenIndex: 0 },
        ]
  );

  // SendOverNetwork state
  const [targetNet, setTargetNet] = useState<string>(
    activation && activation.type === 'SendOverNetwork'
      ? activation.targetNet
      : ''
  );
  const [targetPlace, setTargetPlace] = useState<string>(
    activation && activation.type === 'SendOverNetwork'
      ? activation.targetPlace
      : ''
  );

  const [errors, setErrors] = useState<string[]>([]);

  // Expose triggerSave method to parent via ref
  useImperativeHandle(ref, () => ({
    triggerSave: (): boolean => {
      const result = handleSave();
      return result;
    },
  }));

  const handleTypeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newType = e.target.value as ActivationType;
    setType(newType);
    setErrors([]);

    // Reset inputs for arithmetic operations using first numeric input
    if (newType === 'Add' || newType === 'Sub' || newType === 'Multiply') {
      const defaultInputNumber = numericInputs.length > 0 ? numericInputs[0].number : 1;
      setInputs([
        { type: 'input', number: defaultInputNumber, tokenIndex: 0 },
        { type: 'input', number: defaultInputNumber, tokenIndex: 0 },
      ]);
    }
  };

  const handleAddInput = () => {
    const nextInputNumber = numericInputs.length > 0 ? numericInputs[0].number : 1;
    setInputs([...inputs, { type: 'input', number: nextInputNumber, tokenIndex: 0 }]);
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
    const newErrors: string[] = [];

    // Parse outputs for Move/Copy/Arithmetic/SetCarTargets
    let parsedOutputs: number[] | undefined = undefined;
    const supportsOutputs = type === 'Move' || type === 'Copy' || type === 'Add' || type === 'Sub' || type === 'Multiply' || type === 'SetCarTargets';
    if (supportsOutputs && outputsText.trim() !== '') {
      const parts = outputsText.split(',').map((s) => s.trim()).filter((s) => s !== '');
      parsedOutputs = [];
      for (const part of parts) {
        const num = parseInt(part, 10);
        if (isNaN(num) || num < 1 || num > outputCount) {
          newErrors.push(`Output "${part}" must be a number between 1 and ${outputCount}`);
        } else if (!parsedOutputs.includes(num)) {
          parsedOutputs.push(num);
        }
      }
      // If all parsed successfully but empty, set to undefined (default behavior)
      if (parsedOutputs.length === 0) {
        parsedOutputs = undefined;
      }
    }

    // Validation based on type
    if (type === 'Move' || type === 'Copy' || type === 'ConsumeInput') {
      if (input.number < 1 || input.number > inputCount) {
        newErrors.push(`Input number must be between 1 and ${inputCount}`);
      }
    }

    if (type === 'SetCarTargets') {
      if (carInput.number < 1 || carInput.number > inputCount) {
        newErrors.push(`Car input number must be between 1 and ${inputCount}`);
      }
      if (stringInput.number < 1 || stringInput.number > inputCount) {
        newErrors.push(`String input number must be between 1 and ${inputCount}`);
      }
      // Check that car input is actually a car place
      const carPlace = inputPlaces.find((p) => p.number === carInput.number);
      if (carPlace && carPlace.placeType !== 'car') {
        newErrors.push(`Car input must be a car-type place, got ${carPlace.placeType}`);
      }
      // Check that string input is actually a string place
      const stringPlace = inputPlaces.find((p) => p.number === stringInput.number);
      if (stringPlace && stringPlace.placeType !== 'string') {
        newErrors.push(`String input must be a string-type place, got ${stringPlace.placeType}`);
      }
    }

    if (type === 'Add' || type === 'Sub' || type === 'Multiply') {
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

    if (type === 'SendOverNetwork') {
      if (input.number < 1 || input.number > inputCount) {
        newErrors.push(`Input number must be between 1 and ${inputCount}`);
      }
      if (!targetNet || targetNet.trim() === '') {
        newErrors.push('Target Network ID is required');
      }
      if (!targetPlace || targetPlace.trim() === '') {
        newErrors.push('Target Place Name is required');
      }
      // Warning for network mode (not implemented yet)
      if (targetNet.includes('/')) {
        newErrors.push(
          'Network mode (WebSocket) is not yet implemented. Use simple network IDs for local mode (BroadcastChannel).'
        );
      }
    }

    if (newErrors.length > 0) {
      setErrors(newErrors);
      return false; // Validation failed
    }
    // Build activation object
    const id = activation?.id || `act-${Date.now()}-${Math.random()}`;
    let newActivation: Activation;

    switch (type) {
      case 'Move':
        newActivation = {
          id,
          type: 'Move',
          input,
          outputs: parsedOutputs,
        } as MoveActivation;
        break;

      case 'Copy':
        newActivation = {
          id,
          type: 'Copy',
          input,
          outputs: parsedOutputs,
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
          outputs: parsedOutputs,
        } as ArithmeticActivation;
        break;

      case 'Sub':
        newActivation = {
          id,
          type: 'Sub',
          inputs,
          outputs: parsedOutputs,
        } as ArithmeticActivation;
        break;
      case 'Multiply':
        newActivation = {
          id,
          type: 'Multiply',
          inputs,
          outputs: parsedOutputs,
        } as ArithmeticActivation;
        break;
      case 'SendOverNetwork':
        newActivation = {
          id,
          type: 'SendOverNetwork',
          input,
          targetNet: targetNet.trim(),
          targetPlace: targetPlace.trim(),
        } as SendOverNetworkActivation;
        break;

      case 'ConsumeInput':
        newActivation = {
          id,
          type: 'ConsumeInput',
          input,
        } as ConsumeInputActivation;
        break;

      case 'SetCarTargets':
        newActivation = {
          id,
          type: 'SetCarTargets',
          carInput,
          stringInput,
          outputs: parsedOutputs,
        } as SetCarTargetsActivation;
        break;
    }

    onSave(newActivation);
    return true; // Validation passed and saved
  };

  const handleSaveAsCopy = (): boolean => {
    const newErrors: string[] = [];

    // Parse outputs for Move/Copy/Arithmetic/SetCarTargets
    let parsedOutputs: number[] | undefined = undefined;
    const supportsOutputs = type === 'Move' || type === 'Copy' || type === 'Add' || type === 'Sub' || type === 'Multiply' || type === 'SetCarTargets';
    if (supportsOutputs && outputsText.trim() !== '') {
      const parts = outputsText.split(',').map((s) => s.trim()).filter((s) => s !== '');
      parsedOutputs = [];
      for (const part of parts) {
        const num = parseInt(part, 10);
        if (isNaN(num) || num < 1 || num > outputCount) {
          newErrors.push(`Output "${part}" must be a number between 1 and ${outputCount}`);
        } else if (!parsedOutputs.includes(num)) {
          parsedOutputs.push(num);
        }
      }
      if (parsedOutputs.length === 0) {
        parsedOutputs = undefined;
      }
    }

    // Validation based on type
    if (type === 'Move' || type === 'Copy' || type === 'ConsumeInput') {
      if (input.number < 1 || input.number > inputCount) {
        newErrors.push(`Input number must be between 1 and ${inputCount}`);
      }
    }

    if (type === 'SetCarTargets') {
      if (carInput.number < 1 || carInput.number > inputCount) {
        newErrors.push(`Car input number must be between 1 and ${inputCount}`);
      }
      if (stringInput.number < 1 || stringInput.number > inputCount) {
        newErrors.push(`String input number must be between 1 and ${inputCount}`);
      }
      // Check that car input is actually a car place
      const carPlace = inputPlaces.find((p) => p.number === carInput.number);
      if (carPlace && carPlace.placeType !== 'car') {
        newErrors.push(`Car input must be a car-type place, got ${carPlace.placeType}`);
      }
      // Check that string input is actually a string place
      const stringPlace = inputPlaces.find((p) => p.number === stringInput.number);
      if (stringPlace && stringPlace.placeType !== 'string') {
        newErrors.push(`String input must be a string-type place, got ${stringPlace.placeType}`);
      }
    }

    if (type === 'Add' || type === 'Sub' || type === 'Multiply') {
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

    if (type === 'SendOverNetwork') {
      if (input.number < 1 || input.number > inputCount) {
        newErrors.push(`Input number must be between 1 and ${inputCount}`);
      }
      if (!targetNet || targetNet.trim() === '') {
        newErrors.push('Target Network ID is required');
      }
      if (!targetPlace || targetPlace.trim() === '') {
        newErrors.push('Target Place Name is required');
      }
      if (targetNet.includes('/')) {
        newErrors.push(
          'Network mode (WebSocket) is not yet implemented. Use simple network IDs for local mode (BroadcastChannel).'
        );
      }
    }

    if (newErrors.length > 0) {
      setErrors(newErrors);
      return false;
    }

    // Build activation object with new ID
    const id = `act-${Date.now()}-${Math.random()}`;
    let newActivation: Activation;

    switch (type) {
      case 'Move':
        newActivation = {
          id,
          type: 'Move',
          input,
          outputs: parsedOutputs,
        } as MoveActivation;
        break;

      case 'Copy':
        newActivation = {
          id,
          type: 'Copy',
          input,
          outputs: parsedOutputs,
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
          outputs: parsedOutputs,
        } as ArithmeticActivation;
        break;

      case 'Sub':
        newActivation = {
          id,
          type: 'Sub',
          inputs,
          outputs: parsedOutputs,
        } as ArithmeticActivation;
        break;
      case 'Multiply':
        newActivation = {
          id,
          type: 'Multiply',
          inputs,
          outputs: parsedOutputs,
        } as ArithmeticActivation;
        break;
      case 'SendOverNetwork':
        newActivation = {
          id,
          type: 'SendOverNetwork',
          input,
          targetNet: targetNet.trim(),
          targetPlace: targetPlace.trim(),
        } as SendOverNetworkActivation;
        break;

      case 'ConsumeInput':
        newActivation = {
          id,
          type: 'ConsumeInput',
          input,
        } as ConsumeInputActivation;
        break;

      case 'SetCarTargets':
        newActivation = {
          id,
          type: 'SetCarTargets',
          carInput,
          stringInput,
          outputs: parsedOutputs,
        } as SetCarTargetsActivation;
        break;
    }

    if (onSaveAsCopy) {
      onSaveAsCopy(newActivation);
    }
    return true;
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
          {Object.entries(activationRegistry).map(([activationType, reg]) => {
            // Skip numeric-only operations if no numeric inputs
            if (reg.requiresNumericInputs && !hasNumericInputs) {
              return null;
            }
            // Skip SetCarTargets if no car or string inputs
            if (activationType === 'SetCarTargets' && (carInputs.length === 0 || stringInputs.length === 0)) {
              return null;
            }
            return (
              <option key={activationType} value={activationType}>
                {reg.label}
              </option>
            );
          })}
        </select>
      </div>

      {/* Move/Copy/ConsumeInput Fields */}
      {(type === 'Move' || type === 'Copy' || type === 'ConsumeInput') && (
        <>
              <div className="form-field">
                <label>Input:</label>
                <InputSelector
                  inputRef={input}
                  onChange={setInput}
                  inputCount={inputCount}
                  showTokenIndex={type !== 'ConsumeInput'}
                  requireTokenIndex={false}
                  inputPlaces={inputPlaces}
                />
              </div>

          {/* Output selection for Move/Copy only */}
          {(type === 'Move' || type === 'Copy') && outputCount > 0 && (
            <div className="form-field">
              <label htmlFor="outputs-selection">Outputs (optional):</label>
              <input
                id="outputs-selection"
                type="text"
                value={outputsText}
                onChange={(e) => setOutputsText(e.target.value)}
                placeholder="e.g., 1, 3 (empty = all)"
              />
            </div>
          )}
        </>
      )}

      {/* Clear has no fields */}
      {type === 'Clear' && (
        <div className="info-message">
          This operation clears all output places (removes all tokens).
        </div>
      )}

      {/* Add/Sub/Multiply Fields */}
      {(type === 'Add' || type === 'Sub' || type === 'Multiply') && (
        <>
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
          </div>

          {/* Output selection for arithmetic */}
          {outputCount > 0 && (
            <div className="form-field">
              <label htmlFor="outputs-selection">Outputs (optional):</label>
              <input
                id="outputs-selection"
                type="text"
                value={outputsText}
                onChange={(e) => setOutputsText(e.target.value)}
                placeholder="e.g., 1, 3 (empty = first output)"
              />
            </div>
          )}
        </>
      )}

      {/* SendOverNetwork Fields */}
      {type === 'SendOverNetwork' && (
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

          <div className="form-field">
            <label htmlFor="target-net">Target Network ID:</label>
            <input
              id="target-net"
              type="text"
              value={targetNet}
              onChange={(e) => setTargetNet(e.target.value)}
              placeholder="e.g., Controller2"
            />
          </div>

          <div className="form-field">
            <label htmlFor="target-place">Target Place Name:</label>
            <input
              id="target-place"
              type="text"
              value={targetPlace}
              onChange={(e) => setTargetPlace(e.target.value)}
              placeholder="e.g., temp_in"
            />
          </div>

          <div className="info-message">
            SendOverNetwork sends tokens to another browser tab via BroadcastChannel.
            Tokens are consumed from the input place after sending.
          </div>
        </>
      )}

      {/* SetCarTargets Fields */}
      {type === 'SetCarTargets' && (
        <>
          <div className="form-field">
            <label>Car Input (car-type place):</label>
            <InputSelector
              inputRef={carInput}
              onChange={setCarInput}
              inputCount={inputCount}
              showTokenIndex={true}
              requireTokenIndex={false}
              allowedInputNumbers={carInputs.map((p) => p.number)}
              inputPlaces={inputPlaces}
            />
          </div>

          <div className="form-field">
            <label>String Input (comma-separated targets):</label>
            <InputSelector
              inputRef={stringInput}
              onChange={setStringInput}
              inputCount={inputCount}
              showTokenIndex={true}
              requireTokenIndex={false}
              allowedInputNumbers={stringInputs.map((p) => p.number)}
              inputPlaces={inputPlaces}
            />
          </div>

          {outputCount > 0 && (
            <div className="form-field">
              <label htmlFor="outputs-selection">Outputs (optional):</label>
              <input
                id="outputs-selection"
                type="text"
                value={outputsText}
                onChange={(e) => setOutputsText(e.target.value)}
                placeholder="e.g., 1, 3 (empty = all)"
              />
            </div>
          )}

          <div className="info-message">
            SetCarTargets takes a car token and a string token (e.g., "hotel1, exit2"),
            then outputs the car with updated targets array. Both inputs are consumed.
          </div>
        </>
      )}

      {/* Output info */}
      <div className="info-message">
        {type === 'Clear'
          ? 'Outputs to: All output places'
          : type === 'ConsumeInput'
          ? 'Outputs to: None (tokens are consumed from input, no output)'
          : type === 'SendOverNetwork'
          ? 'Outputs to: Network (tokens consumed locally)'
          : type === 'SetCarTargets'
          ? outputsText.trim() !== ''
            ? `Outputs to: ${outputsText} (specified outputs only)`
            : 'Outputs to: All output places'
          : (type === 'Add' || type === 'Sub' || type === 'Multiply')
          ? outputsText.trim() !== ''
            ? `Outputs to: ${outputsText} (specified outputs only)`
            : 'Outputs to: Output1 (first output place)'
          : outputsText.trim() !== ''
          ? `Outputs to: ${outputsText} (specified outputs only)`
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
        {activation && onSaveAsCopy && (
          <button type="button" className="save-copy-btn" onClick={handleSaveAsCopy}>
            Save a Copy
          </button>
        )}
        <button type="button" className="save-btn" onClick={handleSave}>
          Save
        </button>
      </div>
    </div>
  );
});

export default ActivationBuilder;
