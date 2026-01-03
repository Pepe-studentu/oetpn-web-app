import React from 'react';
import type { InputReference } from '../../models/guards';
import type { InputPlaceInfo } from '../../utils/conditionTopologyValidator';
import './InputSelector.css';

interface InputSelectorProps {
  inputRef: InputReference;
  onChange: (inputRef: InputReference) => void;
  inputCount: number;
  showTokenIndex?: boolean;
  requireTokenIndex?: boolean;
  allowedInputNumbers?: number[]; // If specified, only show these input numbers
  inputPlaces?: InputPlaceInfo[]; // For displaying place names
}

const InputSelector: React.FC<InputSelectorProps> = ({
  inputRef,
  onChange,
  inputCount,
  showTokenIndex = false,
  requireTokenIndex = false,
  allowedInputNumbers,
  inputPlaces,
}) => {
  // Filter input numbers if allowedInputNumbers is specified
  const availableInputs = allowedInputNumbers
    ? allowedInputNumbers
    : Array.from({ length: inputCount }, (_, i) => i + 1);

  // Helper to get display label for an input number
  const getInputLabel = (num: number): string => {
    if (!inputPlaces) {
      return `Input${num}`;
    }
    const placeInfo = inputPlaces.find((p) => p.number === num);
    if (!placeInfo) {
      return `Input${num}`;
    }
    return `Input${num}: ${placeInfo.placeName} (${placeInfo.placeType})`;
  };
  const handleInputNumberChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newNumber = parseInt(e.target.value);
    onChange({
      ...inputRef,
      number: newNumber,
    });
  };

  const handleTokenIndexChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const value = e.target.value;
    onChange({
      ...inputRef,
      tokenIndex: value === 'all' ? undefined : parseInt(value),
    });
  };

  return (
    <div className="input-selector">
      <select
        className="input-number-select"
        value={inputRef.number}
        onChange={handleInputNumberChange}
      >
        {availableInputs.map((num) => (
          <option key={num} value={num}>
            {getInputLabel(num)}
          </option>
        ))}
      </select>

      {showTokenIndex && (
        <select
          className="token-index-select"
          value={inputRef.tokenIndex !== undefined ? inputRef.tokenIndex : 'all'}
          onChange={handleTokenIndexChange}
        >
          {!requireTokenIndex && <option value="all">All tokens</option>}
          <option value="0">[0]</option>
          <option value="1">[1]</option>
          <option value="2">[2]</option>
          <option value="3">[3]</option>
          <option value="4">[4]</option>
        </select>
      )}
    </div>
  );
};

export default InputSelector;
