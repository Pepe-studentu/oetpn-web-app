import React, { useState, useEffect, useRef } from 'react';
import type { Condition } from '../../models/guards';
import { parseCondition } from '../../utils/conditionParser';
import {
  validateConditionTopology,
  getAvailableReferences,
  type InputPlaceInfo,
} from '../../utils/conditionTopologyValidator';
import './ConditionBuilder.css';

interface ConditionBuilderProps {
  condition: Condition;
  onChange: (condition: Condition) => void;
  inputCount: number;
  inputPlaces: InputPlaceInfo[];
  onValidationChange?: (isValid: boolean) => void;
  autoFocus?: boolean;
}

const ConditionBuilder: React.FC<ConditionBuilderProps> = ({
  condition,
  onChange,
  inputCount,
  inputPlaces,
  onValidationChange,
  autoFocus = false,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(condition.text);
  const [showSyntaxHelp, setShowSyntaxHelp] = useState(false);
  const [topologyErrors, setTopologyErrors] = useState<string[]>([]);
  const [localAst, setLocalAst] = useState(condition.ast);
  const [localParseError, setLocalParseError] = useState(condition.parseError);

  // Notify parent of validation status - use LOCAL state, not props
  useEffect(() => {
    const hasParseError = localParseError !== undefined && condition.text.trim() !== '';
    const hasTopologyError = topologyErrors.length > 0;
    const isEmpty = condition.text.trim() === '';
    const isValid = !isEmpty && !hasParseError && !hasTopologyError && localAst !== null;

    console.log('[ConditionBuilder] Validation check:', {
      isEmpty,
      hasParseError,
      hasTopologyError,
      hasAst: localAst !== null,
      isValid,
      conditionText: condition.text.substring(0, 50)
    });

    if (onValidationChange) {
      console.log('[ConditionBuilder] Calling onValidationChange with:', isValid);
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
    console.log('[ConditionBuilder] parseAndValidate called with text:', textToParse);

    if (textToParse.trim() === '') {
      console.log('[ConditionBuilder] Empty text, clearing condition');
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
    console.log('[ConditionBuilder] Parsing condition...');
    try {
      const ast = parseCondition(textToParse);
      console.log('[ConditionBuilder] Parse SUCCESS, AST:', ast);

      // Parsing succeeded - now validate topology
      console.log('[ConditionBuilder] Validating topology...');

      // Warn if no inputs are connected
      if (inputPlaces.length === 0) {
        console.log('[ConditionBuilder] WARNING: No inputs connected to transition');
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
      console.log('[ConditionBuilder] Topology errors:', topoErrors);

      if (topoErrors.length > 0) {
        // Topology validation failed
        console.log('[ConditionBuilder] Topology validation FAILED');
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
        console.log('[ConditionBuilder] All validation PASSED');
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
      console.log('[ConditionBuilder] Parse FAILED:', (error as Error).message);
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
      console.log('[ConditionBuilder] Parsing condition on mount');
      parseAndValidate(condition.text);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Only run on mount

  // Auto-focus the textarea if requested (for new guards)
  useEffect(() => {
    if (autoFocus && textareaRef.current) {
      console.log('[ConditionBuilder] Auto-focusing condition textarea');
      textareaRef.current.focus();
    }
  }, [autoFocus]);

  const handleBlur = () => {
    console.log('[ConditionBuilder] handleBlur called');
    console.log('[ConditionBuilder] text:', text);
    console.log('[ConditionBuilder] inputPlaces:', inputPlaces);
    parseAndValidate(text);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    // Allow Ctrl+Enter to blur (trigger parse)
    if (e.ctrlKey && e.key === 'Enter') {
      (e.currentTarget as HTMLTextAreaElement).blur();
    }
  };

  const hasParseError = localParseError !== undefined && text.trim() !== '';
  const hasTopologyError = topologyErrors.length > 0;
  const isValid = localAst !== null && text.trim() !== '' && !hasTopologyError;

  return (
    <div className="condition-builder">
      <label htmlFor="condition-text">Condition Expression:</label>
      <textarea
        ref={textareaRef}
        id="condition-text"
        className={`condition-textarea ${hasParseError || hasTopologyError ? 'error' : ''}`}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        placeholder="e.g., $1.count > 0 && $2[0] < 5"
        rows={4}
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

      <div className="syntax-help-section">
        <button
          type="button"
          className="syntax-help-toggle"
          onClick={() => setShowSyntaxHelp(!showSyntaxHelp)}
        >
          {showSyntaxHelp ? '▼' : '▶'} Syntax Help
        </button>

        {showSyntaxHelp && (
          <div className="syntax-help-content">
            <h4>Available References (for this transition)</h4>
            {inputPlaces.length === 0 ? (
              <p className="no-inputs-warning">
                This transition has no input arcs. Connect places to this transition to use references.
              </p>
            ) : (
              <ul className="available-refs">
                {getAvailableReferences(inputPlaces).map((ref, i) => (
                  <li key={i}>{ref}</li>
                ))}
              </ul>
            )}

            <h4>General Syntax</h4>
            <ul>
              <li>
                <code>$N[i]</code> - Token at index i (e.g., <code>$1[0]</code>)
              </li>
            </ul>

            <h4>Place Properties</h4>
            <ul>
              <li>
                <code>.count</code> - Number of tokens (e.g., <code>$1.count &gt; 0</code>)
              </li>
              <li>
                <code>.full</code> - Place at capacity (e.g., <code>$1.full</code> or <code>!$2.full</code>)
              </li>
              <li>
                <code>.hasCarForMe</code> - Car routing (e.g., <code>$1.hasCarForMe</code>)
              </li>
            </ul>

            <h4>Token Properties (Car type)</h4>
            <ul>
              <li>
                <code>.model</code>, <code>.number</code>, <code>.color</code>
              </li>
              <li>
                <code>.isBus</code>, <code>.isTaxi</code>, <code>.isPriority</code>
              </li>
              <li>
                <code>.targets</code> - Array of route targets
              </li>
            </ul>

            <h4>Operators</h4>
            <ul>
              <li>
                <strong>Comparison:</strong> <code>&gt;</code>, <code>&lt;</code>, <code>==</code>, <code>!=</code>, <code>&gt;=</code>, <code>&lt;=</code>
              </li>
              <li>
                <strong>Logical:</strong> <code>&amp;&amp;</code> (AND), <code>||</code> (OR), <code>!</code> (NOT)
              </li>
              <li>
                <strong>Arithmetic:</strong> <code>+</code>, <code>-</code>, <code>*</code>, <code>/</code>, <code>%</code>
              </li>
              <li>
                <strong>Grouping:</strong> <code>(</code> <code>)</code>
              </li>
            </ul>

            <h4>Examples</h4>
            <ul>
              <li>
                <code>$1.count &gt; 0</code> - Place has tokens
              </li>
              <li>
                <code>$1[0] &gt; 5.5 &amp;&amp; $2.count &lt; 10</code> - Compound condition
              </li>
              <li>
                <code>$1.hasCarForMe</code> - Car routing
              </li>
              <li>
                <code>$1[0] + $2[0] &gt; 100</code> - Arithmetic
              </li>
            </ul>
          </div>
        )}
      </div>
    </div>
  );
};

export default ConditionBuilder;
