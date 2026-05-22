import React, { useState } from 'react';
import {
  getAvailableReferences,
  type InputPlaceInfo,
} from '../../utils/conditionTopologyValidator';
import { getAllFunctionNames } from '../../mods/stdlib';
import './ConditionBuilder.css';

interface DslSyntaxHelpProps {
  mode: 'condition' | 'activation';
  inputPlaces: InputPlaceInfo[];
  /** Only used in activation mode, to surface valid $outN ranges. */
  outputCount?: number;
}

/**
 * Collapsible syntax-help panel shared by the condition builder and the
 * activation builder. The mode toggles between condition-only docs (no $out,
 * no `;`) and activation-program docs.
 */
const DslSyntaxHelp: React.FC<DslSyntaxHelpProps> = ({ mode, inputPlaces, outputCount = 0 }) => {
  const [open, setOpen] = useState(false);
  const fns = getAllFunctionNames();

  return (
    <div className="syntax-help-section">
      <button
        type="button"
        className="syntax-help-toggle"
        onClick={() => setOpen(!open)}
      >
        {open ? '▼' : '▶'} Syntax Help
      </button>

      {open && (
        <div className="syntax-help-content">
          <h4>Available references (for this transition)</h4>
          {inputPlaces.length === 0 ? (
            <p className="no-inputs-warning">
              This transition has no input arcs. Connect places to use input references.
            </p>
          ) : (
            <ul className="available-refs">
              {getAvailableReferences(inputPlaces).map((ref, i) => (
                <li key={i}>{ref}</li>
              ))}
            </ul>
          )}

          {mode === 'activation' && (
            <>
              <h4>Output references</h4>
              <ul>
                <li>
                  <code>$out1</code>, <code>$out2</code>, … —{' '}
                  {outputCount > 0
                    ? `valid values are $out1 through $out${outputCount} (one per output place)`
                    : 'this transition has no output arcs yet'}
                </li>
              </ul>

              <h4>Writing results</h4>
              <ul>
                <li>
                  <code>$out1 := &lt;expression&gt;</code> — assign a value to the first output.
                </li>
                <li>
                  Separate multiple assignments with <code>;</code>:
                  {' '}
                  <code>$out1 := $1[0] + 1; $out2 := $2[0]</code>
                </li>
                <li>
                  A bare expression with no <code>:=</code> is shorthand for
                  {' '}
                  <code>$out1 := &lt;expression&gt;</code>.
                </li>
              </ul>

              <h4>How values become tokens</h4>
              <ul>
                <li>
                  A place is a buffer of tokens. <code>$out1 := value</code>{' '}
                  pushes onto the front of output place 1.
                </li>
                <li>
                  A <strong>list</strong> spreads: each element becomes its own
                  token. <code>$out1 := split($1[0], ",")</code> on{' '}
                  <code>"a,b"</code> pushes <em>two</em> tokens, <code>a</code>{' '}
                  and <code>b</code> — likewise <code>list(...)</code>.
                </li>
                <li>
                  A scalar or a composite value (a car, a record — anything
                  with named fields) is a single token. A car's{' '}
                  <code>.targets</code> list stays inside the one car token.
                </li>
                <li>
                  An empty list pushes nothing — a way to emit conditionally.
                </li>
              </ul>

              <h4>Token consumption</h4>
              <ul>
                <li>
                  Every <code>$N[i]</code> the expression mentions is
                  automatically consumed when the activation fires.
                </li>
                <li>
                  Place-level reads like <code>$1.count</code> do not consume.
                </li>
                <li>
                  To read without consuming, mark the place constant or use a
                  Copy activation.
                </li>
              </ul>
            </>
          )}

          <h4>References to inputs</h4>
          <ul>
            <li><code>$N</code> — the Nth input place (e.g. <code>$1</code>).</li>
            <li><code>$N[i]</code> — the i-th token of the Nth input (e.g. <code>$1[0]</code>).</li>
            <li><code>$t</code> — the firing transition's tag list (used by routing methods).</li>
          </ul>

          <h4>Place properties</h4>
          <ul>
            <li><code>$N.count</code> — number of tokens in the place</li>
            <li><code>$N.full</code> — true when count ≥ capacity</li>
            <li><code>$N.empty</code> — true when count is 0</li>
            <li><code>$N.capacity</code>, <code>$N.name</code>, <code>$N.type</code></li>
          </ul>

          <h4>Field and method access on tokens</h4>
          <ul>
            <li>
              <code>$1[0].field</code> — read any field defined by the token
              type's mod (for cars: <code>.model</code>, <code>.color</code>,
              {' '}<code>.targets</code>, <code>.isBus</code>,{' '}
              <code>.isTaxi</code>, <code>.isPriority</code>).
            </li>
            <li>
              Chained access works: <code>$1[0].pos.x</code>,{' '}
              <code>$1[0].targets.length</code>.
            </li>
            <li>
              <code>$1[0].method(args)</code> — call a method registered by
              the token type's mod. For cars:{' '}
              <code>$1[0].isForMe($t)</code>,{' '}
              <code>$1[0].hasTarget("exit_north")</code>,{' '}
              <code>$1[0].withTargets(["a","b"])</code>.
            </li>
          </ul>

          <h4>Free functions (stdlib)</h4>
          <p style={{ margin: '4px 0', color: '#666' }}>
            Called like <code>gcd($1[0], $2[0])</code>. New ones can be
            registered in <code>src/mods/stdlib/</code>.
          </p>
          {fns.length > 0 ? (
            <ul className="available-refs" style={{ columns: 2 }}>
              {fns.map((name) => (
                <li key={name}><code>{name}</code></li>
              ))}
            </ul>
          ) : (
            <p style={{ color: '#888' }}>(no functions registered)</p>
          )}

          <h4>Operators</h4>
          <ul>
            <li>
              <strong>Comparison:</strong>{' '}
              <code>&gt;</code>, <code>&lt;</code>, <code>==</code>,{' '}
              <code>!=</code>, <code>&gt;=</code>, <code>&lt;=</code>
            </li>
            <li>
              <strong>Logical:</strong> <code>&amp;&amp;</code> (and),{' '}
              <code>||</code> (or), <code>!</code> (not)
            </li>
            <li>
              <strong>Arithmetic:</strong> <code>+</code>, <code>-</code>,{' '}
              <code>*</code>, <code>/</code>, <code>%</code>, unary{' '}
              <code>-</code>
            </li>
            <li>
              <strong>String:</strong> <code>+</code> concatenates if either
              side is a string
            </li>
            <li><strong>Grouping:</strong> <code>(</code> <code>)</code></li>
          </ul>

          <h4>Examples</h4>
          {mode === 'condition' ? (
            <ul>
              <li>
                <code>$1.count &gt; 0</code> — place has at least one token
              </li>
              <li>
                <code>$1[0] &gt; 5 &amp;&amp; $2.count &lt; 10</code>
              </li>
              <li>
                <code>$1[0].isForMe($t)</code> — car routing
              </li>
              <li>
                <code>gcd($1[0], $2[0]) == 1</code> — coprimality check
              </li>
            </ul>
          ) : (
            <ul>
              <li>
                <code>$out1 := $1[0] + $2[0]</code> — sum two integer tokens
              </li>
              <li>
                <code>$out1 := gcd($1[0], $2[0])</code> — compute GCD
              </li>
              <li>
                <code>$out1 := upper($1[0])</code> — uppercase a string
              </li>
              <li>
                <code>$out1 := $1[0].withTargets(split($2[0], ","))</code>{' '}
                — update a car's targets from a comma-separated string
              </li>
              <li>
                <code>$out1 := $1[0]; $out2 := $1[0]</code> — duplicate one
                token onto two outputs
              </li>
            </ul>
          )}
        </div>
      )}
    </div>
  );
};

export default DslSyntaxHelp;
