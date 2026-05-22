import React, { useState, useImperativeHandle, forwardRef } from 'react';
import type {
  Activation,
  ActivationType,
  InputReference,
  MoveActivation,
  CopyActivation,
  ExpressionActivation,
} from '../../models/guards';
import type {
  InputPlaceInfo,
  OutputPlaceInfo,
} from '../../activations/types';
import { activationRegistry } from '../../activations';
import { constructActivation } from '../../activations/utils';
import { parseProgram } from '../../utils/conditionParser';
import InputSelector from './InputSelector';
import DslSyntaxHelp from './DslSyntaxHelp';
import DslEditor from './DslEditor';
import './ActivationBuilder.css';

interface ActivationBuilderProps {
  activation: Activation | null;
  onSave: (activation: Activation) => void;
  onSaveAsCopy?: (activation: Activation) => void;
  onCancel: () => void;
  inputCount: number;
  outputCount: number;
  inputPlaces: InputPlaceInfo[];
  outputPlaces?: OutputPlaceInfo[];
}

export interface ActivationBuilderRef {
  triggerSave: () => boolean;
}

const ActivationBuilder = forwardRef<ActivationBuilderRef, ActivationBuilderProps>(({
  activation,
  onSave,
  onSaveAsCopy,
  onCancel,
  inputCount,
  outputCount,
  inputPlaces,
  outputPlaces,
}, ref) => {
  const [type, setType] = useState<ActivationType>(activation?.type || 'Move');

  const [input, setInput] = useState<InputReference>(
    activation && (activation.type === 'Move' || activation.type === 'Copy' || activation.type === 'ConsumeInput' || activation.type === 'SendOverNetwork')
      ? activation.input
      : { type: 'input', number: 1, tokenIndex: 0 }
  );

  const [outputsText, setOutputsText] = useState<string>(() => {
    if (!activation) return '';
    if (activation.type === 'Move' || activation.type === 'Copy') {
      const outputs = (activation as MoveActivation | CopyActivation).outputs;
      return outputs ? outputs.join(', ') : '';
    }
    return '';
  });

  const [expressionText, setExpressionText] = useState<string>(
    activation && activation.type === 'Expression' ? (activation as ExpressionActivation).expression : '$out1 := $1[0]'
  );

  const [targetNet, setTargetNet] = useState<string>(
    activation && activation.type === 'SendOverNetwork' ? activation.targetNet : ''
  );
  const [targetPlace, setTargetPlace] = useState<string>(
    activation && activation.type === 'SendOverNetwork' ? activation.targetPlace : ''
  );

  const [errors, setErrors] = useState<string[]>([]);

  useImperativeHandle(ref, () => ({
    triggerSave: (): boolean => handleSave(),
  }));

  const handleTypeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setType(e.target.value as ActivationType);
    setErrors([]);
  };

  const buildFormData = (): { data: Record<string, unknown>; errors: string[] } => {
    const newErrors: string[] = [];

    let parsedOutputs: number[] | undefined = undefined;
    const supportsOutputs = type === 'Move' || type === 'Copy';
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
      if (parsedOutputs.length === 0) parsedOutputs = undefined;
    }

    if (type === 'Move' || type === 'Copy' || type === 'ConsumeInput') {
      if (input.number < 1 || input.number > inputCount) {
        newErrors.push(`Input number must be between 1 and ${inputCount}`);
      }
    }

    if (type === 'Expression') {
      const expr = expressionText.trim();
      if (expr === '') {
        newErrors.push('Expression body cannot be empty.');
      } else {
        try {
          parseProgram(expr);
        } catch (err) {
          newErrors.push(`Parse error: ${(err as Error).message}`);
        }
      }
      if (outputCount === 0) {
        newErrors.push('Expression activations require at least one output');
      }
    }

    if (type === 'SendOverNetwork') {
      if (input.number < 1 || input.number > inputCount) {
        newErrors.push(`Input number must be between 1 and ${inputCount}`);
      }
      if (!targetNet || targetNet.trim() === '') newErrors.push('Target Network ID is required');
      if (!targetPlace || targetPlace.trim() === '') newErrors.push('Target Place Name is required');
      if (targetNet.includes('/')) {
        newErrors.push('Network mode (WebSocket) is not yet implemented. Use simple network IDs for local mode.');
      }
    }

    return {
      data: {
        input,
        outputs: parsedOutputs,
        expression: expressionText,
        targetNet: targetNet.trim(),
        targetPlace: targetPlace.trim(),
      },
      errors: newErrors,
    };
  };

  const handleSave = (): boolean => {
    const { data, errors: errs } = buildFormData();
    if (errs.length > 0) { setErrors(errs); return false; }
    const id = activation?.id || `act-${Date.now()}-${Math.random()}`;
    const newActivation = constructActivation(type, id, data);
    onSave(newActivation);
    return true;
  };

  const handleSaveAsCopy = (): boolean => {
    const { data, errors: errs } = buildFormData();
    if (errs.length > 0) { setErrors(errs); return false; }
    const id = `act-${Date.now()}-${Math.random()}`;
    const newActivation = constructActivation(type, id, data);
    if (onSaveAsCopy) onSaveAsCopy(newActivation);
    return true;
  };

  const outputsField = outputCount > 0 && (type === 'Move' || type === 'Copy') && (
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
  );

  return (
    <div className="activation-builder">
      <h4>{activation ? 'Edit Activation' : 'Add Activation'}</h4>

      <div className="form-field">
        <label htmlFor="activation-type">Operation Type:</label>
        <select id="activation-type" value={type} onChange={handleTypeChange}>
          {Object.entries(activationRegistry).map(([activationType, reg]) => (
            <option key={activationType} value={activationType}>{reg.label}</option>
          ))}
        </select>
      </div>

      {outputPlaces && outputPlaces.length > 0 && (
        <div className="input-places-hint">
          <span className="hint-label">Output place names:</span>
          {outputPlaces.map((place, i) => (
            <span key={place.placeId} className="place-ref">
              {i + 1}: {place.placeName}
            </span>
          ))}
        </div>
      )}

      {(type === 'Move' || type === 'Copy' || type === 'ConsumeInput') && (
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
          {outputsField}
        </>
      )}

      {type === 'Clear' && (
        <div className="info-message">
          This operation clears all output places (removes all tokens).
        </div>
      )}

      {type === 'Expression' && (
        <>
          <div className="form-field">
            <label htmlFor="expression-body">Expression:</label>
            <DslEditor
              id="expression-body"
              mode="activation"
              value={expressionText}
              onChange={setExpressionText}
              inputTypes={inputPlaces.map((p) => p.placeType)}
              outputCount={outputCount}
              minHeight="11rem"
              placeholder={'$out1 := gcd($1[0], $2[0])'}
            />
          </div>

          <DslSyntaxHelp mode="activation" inputPlaces={inputPlaces} outputCount={outputCount} />
        </>
      )}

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
            <input id="target-net" type="text" value={targetNet} onChange={(e) => setTargetNet(e.target.value)} placeholder="e.g., Controller2" />
          </div>

          <div className="form-field">
            <label htmlFor="target-place">Target Place Name:</label>
            <input id="target-place" type="text" value={targetPlace} onChange={(e) => setTargetPlace(e.target.value)} placeholder="e.g., temp_in" />
          </div>

          <div className="info-message">
            SendOverNetwork sends tokens to another browser tab via BroadcastChannel. Tokens are consumed from the input place after sending.
          </div>
        </>
      )}

      {errors.length > 0 && (
        <div className="validation-errors">
          <strong>Errors:</strong>
          <ul>{errors.map((error, i) => (<li key={i}>{error}</li>))}</ul>
        </div>
      )}

      <div className="action-buttons">
        <button type="button" className="cancel-btn" onClick={onCancel}>Cancel</button>
        {activation && onSaveAsCopy && (
          <button type="button" className="save-copy-btn" onClick={handleSaveAsCopy}>Save a Copy</button>
        )}
        <button type="button" className="save-btn" onClick={handleSave}>Save</button>
      </div>
    </div>
  );
});

export default ActivationBuilder;
