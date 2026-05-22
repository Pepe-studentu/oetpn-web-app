import React, { useState, useEffect } from 'react';
import type { Condition } from '../../models/guards';
import { parseCondition } from '../../utils/conditionParser';
import {
  validateConditionTopology,
  type InputPlaceInfo,
} from '../../utils/conditionTopologyValidator';
import DslSyntaxHelp from './DslSyntaxHelp';
import DslEditor from './DslEditor';
import './ConditionBuilder.css';

interface ConditionBuilderProps {
  condition: Condition;
  onChange: (condition: Condition) => void;
  inputPlaces: InputPlaceInfo[];
  onValidationChange?: (isValid: boolean) => void;
  autoFocus?: boolean;
}

const ConditionBuilder: React.FC<ConditionBuilderProps> = ({
  condition,
  onChange,
  inputPlaces,
  onValidationChange,
  autoFocus = false,
}) => {
  const [text, setText] = useState(condition.text);
  const [topologyErrors, setTopologyErrors] = useState<string[]>([]);
  const [localAst, setLocalAst] = useState(condition.ast);
  const [localParseError, setLocalParseError] = useState(condition.parseError);

  // Notify parent of validation status - use LOCAL state, not props
  useEffect(() => {
    const hasParseError = localParseError !== undefined && condition.text.trim() !== '';
    const hasTopologyError = topologyErrors.length > 0;
    const isEmpty = condition.text.trim() === '';
    const isValid = !isEmpty && !hasParseError && !hasTopologyError && localAst !== null;

    if (onValidationChange) {
      onValidationChange(isValid);
    }
  }, [localParseError, topologyErrors, localAst, condition.text, onValidationChange]);

  // Sync local state when condition changes externally (e.g., from undo/redo)
  useEffect(() => {
    setText(condition.text);
    setLocalAst(condition.ast);
    setLocalParseError(condition.parseError);
  }, [condition.text, condition.ast, condition.parseError]);

  const parseAndValidate = (textToParse: string) => {
    if (textToParse.trim() === '') {
      setLocalAst(null);
      setLocalParseError(undefined);
      onChange({
        ...condition,
        text: textToParse.trim(),
        ast: null,
        parseError: undefined,
      });
      return;
    }

    // Parse the condition
    try {
      const ast = parseCondition(textToParse);
      // Parsing succeeded - now validate topology
      // Warn if no inputs are connected
      if (inputPlaces.length === 0) {
        setTopologyErrors(['⚠ This transition has no input arcs. Connect places to validate references.']);
        setLocalAst(ast);
        setLocalParseError(undefined);
        onChange({
          ...condition,
          text: textToParse,
          ast: ast,
          parseError: undefined,
        });
        return;
      }

      const topoErrors = validateConditionTopology(ast, inputPlaces);
      if (topoErrors.length > 0) {
        // Topology validation failed
        setTopologyErrors(topoErrors.map((e) => e.message));
        setLocalAst(ast);
        setLocalParseError(undefined);
        onChange({
          ...condition,
          text: textToParse,
          ast: ast,
          parseError: undefined,
        });
      } else {
        // All validation passed
        setTopologyErrors([]);
        setLocalAst(ast);
        setLocalParseError(undefined);
        onChange({
          ...condition,
          text: textToParse,
          ast: ast,
          parseError: undefined,
        });
      }
    } catch (error) {
      // Parsing failed
      const errorMessage = (error as Error).message;
      setTopologyErrors([]);
      setLocalAst(null);
      setLocalParseError(errorMessage);
      onChange({
        ...condition,
        text: textToParse,
        ast: null,
        parseError: errorMessage,
      });
    }
  };

  // Parse condition on mount if it has text but no AST
  useEffect(() => {
    if (condition.text.trim() !== '' && condition.ast === null && !condition.parseError) {
      parseAndValidate(condition.text);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Only run on mount

  const handleBlur = () => {
    parseAndValidate(text);
  };

  const hasParseError = localParseError !== undefined && text.trim() !== '';
  const hasTopologyError = topologyErrors.length > 0;
  const isValid = localAst !== null && text.trim() !== '' && !hasTopologyError;

  return (
    <div className="condition-builder">
      <DslEditor
        id="condition-text"
        mode="condition"
        value={text}
        onChange={setText}
        onBlur={handleBlur}
        autoFocus={autoFocus}
        inputTypes={inputPlaces.map((p) => p.placeType)}
        outputCount={0}
        placeholder="e.g., $1.count > 0 && $2[0] < 5"
      />

      {hasParseError && (
        <div className="parse-error">
          <span className="error-icon">⚠</span>
          <span><strong>Syntax Error:</strong> {condition.parseError}</span>
        </div>
      )}

      {hasTopologyError && (
        <div className="topology-error">
          <span className="error-icon">⚠</span>
          <div>
            <strong>Topology Errors:</strong>
            <ul>
              {topologyErrors.map((error, i) => (
                <li key={i}>{error}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {isValid && (
        <div className="parse-success">
          <span className="success-icon">✓</span>
          <span>Condition is valid</span>
        </div>
      )}

      <DslSyntaxHelp mode="condition" inputPlaces={inputPlaces} />
    </div>
  );
};

export default ConditionBuilder;
