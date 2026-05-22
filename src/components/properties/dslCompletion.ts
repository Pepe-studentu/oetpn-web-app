/**
 * Context-aware autocomplete for the OETPN expression DSL.
 *
 * The completion source detects context by regex on the text before the
 * cursor (the standard approach for a StreamLanguage editor) and pulls
 * suggestions from the type registry and the stdlib — no hardcoded per-type
 * knowledge.
 */

import {
  autocompletion,
  type Completion,
  type CompletionContext,
  type CompletionResult,
} from '@codemirror/autocomplete';
import type { Extension } from '@codemirror/state';
import { getType } from '../../mods/types/data';
import { getAllFunctionNames } from '../../mods/stdlib';
import { PLACE_PROPERTIES } from '../../utils/dslSemantics';

export interface DslCompletionContext {
  inputTypes: string[];
  outputCount: number;
}

type Mode = 'condition' | 'activation';

function buildSource(mode: Mode, getCtx: () => DslCompletionContext) {
  return (context: CompletionContext): CompletionResult | null => {
    const { inputTypes, outputCount } = getCtx();

    // 1. $N[i].member — fields and methods of that input's token type.
    const tokenMember = context.matchBefore(/\$\d+\[\d+\]\.\w*/);
    if (tokenMember) {
      const m = /\$(\d+)\[\d+\]\.(\w*)$/.exec(tokenMember.text);
      if (m) {
        const def = getType(inputTypes[parseInt(m[1], 10) - 1] ?? '');
        const options: Completion[] = [];
        if (def) {
          for (const f of def.schema) {
            options.push({ label: f.name, type: 'property', detail: `field · ${f.type}` });
          }
          for (const name of Object.keys(def.methods ?? {})) {
            options.push({ label: name, type: 'method', detail: 'method' });
          }
        }
        return { from: context.pos - m[2].length, options };
      }
    }

    // 2. $N.property — place-level properties.
    const placeMember = context.matchBefore(/\$\d+\.\w*/);
    if (placeMember) {
      const m = /\$\d+\.(\w*)$/.exec(placeMember.text);
      if (m) {
        return {
          from: context.pos - m[1].length,
          options: PLACE_PROPERTIES.map((p) => ({ label: p, type: 'property' })),
        };
      }
    }

    // 3. $-references — inputs, $t, and (activation only) outputs.
    const dollar = context.matchBefore(/\$\w*/);
    if (dollar) {
      const options: Completion[] = [];
      for (let i = 1; i <= inputTypes.length; i++) {
        options.push({ label: `$${i}`, type: 'variable', detail: `input · ${inputTypes[i - 1]}` });
      }
      options.push({ label: '$t', type: 'variable', detail: 'transition tags' });
      if (mode === 'activation') {
        for (let i = 1; i <= outputCount; i++) {
          options.push({ label: `$out${i}`, type: 'variable', detail: 'output' });
        }
      }
      return { from: dollar.from, options };
    }

    // 4. Bare identifier — stdlib functions (but not after a `.`).
    const word = context.matchBefore(/[a-zA-Z_]\w*/);
    if (word && word.from < word.to) {
      const before = context.state.sliceDoc(Math.max(0, word.from - 1), word.from);
      if (before === '.') return null;
      return {
        from: word.from,
        options: getAllFunctionNames().map((n) => ({
          label: n, type: 'function', detail: 'function', apply: `${n}(`,
        })),
      };
    }

    return null;
  };
}

/** Autocomplete extension for the DSL editor. */
export function dslCompletion(mode: Mode, getCtx: () => DslCompletionContext): Extension {
  return autocompletion({ override: [buildSource(mode, getCtx)] });
}
