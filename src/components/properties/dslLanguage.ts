/**
 * CodeMirror language support for the OETPN expression DSL.
 *
 * Three pieces, all driven by the existing lexer/parser in
 * `src/utils/conditionParser.ts`:
 *  - a StreamLanguage tokenizer mirroring the lexer's character rules,
 *  - a HighlightStyle giving each token class a color,
 *  - a linter that runs the real parser and underlines the offending span.
 */

import {
  StreamLanguage,
  LanguageSupport,
  HighlightStyle,
  syntaxHighlighting,
} from '@codemirror/language';
import { linter, type Diagnostic } from '@codemirror/lint';
import { tags as t } from '@lezer/highlight';
import type { Extension } from '@codemirror/state';
import { parseCondition, parseProgram, DslError } from '../../utils/conditionParser';
import { analyzeDsl, type DslDiagnostic } from '../../utils/dslSemantics';
import { dslCompletion, type DslCompletionContext } from './dslCompletion';

// ---------------------------------------------------------------------------
// Tokenizer
// ---------------------------------------------------------------------------

const dslStreamLang = StreamLanguage.define<unknown>({
  name: 'oetpn-dsl',
  token(stream) {
    if (stream.eatSpace()) return null;

    // $-references: $out1, $t, $1
    if (stream.peek() === '$') {
      stream.next();
      if (stream.match(/^out\d+/)) return 'outputRef';
      if (stream.match(/^t(?![a-zA-Z0-9_])/)) return 'transRef';
      if (stream.match(/^\d+/)) return 'placeRef';
      return 'invalid';
    }

    // Quoted strings
    const quote = stream.peek();
    if (quote === '"' || quote === "'") {
      stream.next();
      let escaped = false;
      let c: string | void;
      while ((c = stream.next()) != null) {
        if (c === quote && !escaped) break;
        escaped = !escaped && c === '\\';
      }
      return 'string';
    }

    // Numbers
    if (stream.match(/^\d[\d.]*/)) return 'number';

    // Identifiers: true/false, function calls (followed by `(`), or names
    const word = stream.match(/^[a-zA-Z_]\w*/) as RegExpMatchArray | null;
    if (word) {
      if (word[0] === 'true' || word[0] === 'false') return 'bool';
      return stream.peek() === '(' ? 'function' : 'name';
    }

    // Operators (two-char first) and punctuation
    if (stream.match(/^(:=|&&|\|\||==|!=|>=|<=)/)) return 'operator';
    if (stream.match(/^[-+*/%<>!]/)) return 'operator';
    if (stream.match(/^[()[\].,;]/)) return 'punct';

    stream.next();
    return 'invalid';
  },
  tokenTable: {
    placeRef: t.variableName,
    outputRef: t.special(t.variableName),
    transRef: t.keyword,
    string: t.string,
    number: t.number,
    bool: t.bool,
    function: t.function(t.variableName),
    name: t.propertyName,
    operator: t.operator,
    punct: t.punctuation,
    invalid: t.invalid,
  },
});

// ---------------------------------------------------------------------------
// Colors
// ---------------------------------------------------------------------------

const dslHighlightStyle = HighlightStyle.define([
  { tag: t.variableName, color: '#2563eb' },                       // $1, $2
  { tag: t.special(t.variableName), color: '#9333ea', fontWeight: 'bold' }, // $out1
  { tag: t.keyword, color: '#c2410c', fontWeight: 'bold' },        // $t
  { tag: t.string, color: '#16a34a' },
  { tag: t.number, color: '#0891b2' },
  { tag: t.bool, color: '#c2410c' },
  { tag: t.function(t.variableName), color: '#7c3aed' },           // gcd(...)
  { tag: t.propertyName, color: '#0f766e' },                       // .model, methods
  { tag: t.operator, color: '#475569' },
  { tag: t.punctuation, color: '#94a3b8' },
  { tag: t.invalid, color: '#dc2626' },
]);

// ---------------------------------------------------------------------------
// Linter
// ---------------------------------------------------------------------------

type Mode = 'condition' | 'activation';

/** Maps a parser error to a CodeMirror diagnostic span. */
function toDiagnostic(err: unknown, docLength: number): Diagnostic {
  const message = err instanceof Error ? err.message : String(err);
  if (err instanceof DslError) {
    const from = Math.min(Math.max(0, err.position), docLength);
    const to = Math.min(from + err.length, docLength);
    return { from, to: Math.max(to, Math.min(from + 1, docLength)), severity: 'error', message };
  }
  // No position info — underline the whole document.
  return { from: 0, to: docLength, severity: 'error', message };
}

/** Maps a semantic diagnostic to a CodeMirror diagnostic span. */
function semToDiagnostic(d: DslDiagnostic, docLength: number): Diagnostic {
  if (d.from === undefined || d.to === undefined) {
    return { from: 0, to: docLength, severity: d.severity, message: d.message };
  }
  const from = Math.min(Math.max(0, d.from), docLength);
  const to = Math.min(Math.max(from + 1, d.to), docLength);
  return { from, to, severity: d.severity, message: d.message };
}

/**
 * Lint extension: parses with the real parser, then runs the registry-driven
 * semantic checker. `getCtx` is read fresh on every lint so input types stay
 * current.
 */
function dslLinter(mode: Mode, getCtx: () => DslCompletionContext): Extension {
  return linter((view) => {
    const text = view.state.doc.toString();
    if (text.trim() === '') return [];
    let ast;
    try {
      ast = mode === 'activation' ? parseProgram(text) : parseCondition(text);
    } catch (err) {
      return [toDiagnostic(err, text.length)];
    }
    const { inputTypes, outputCount } = getCtx();
    return analyzeDsl(ast, { mode, inputTypes, outputCount })
      .map((d) => semToDiagnostic(d, text.length));
  });
}

// ---------------------------------------------------------------------------
// Public extension bundle
// ---------------------------------------------------------------------------

/**
 * Full DSL editing support: highlighting, colors, live parse + semantic
 * linting, and context-aware autocomplete. `getCtx` supplies the editor's
 * current input types and output count.
 */
export function dslExtensions(mode: Mode, getCtx: () => DslCompletionContext): Extension[] {
  return [
    new LanguageSupport(dslStreamLang),
    syntaxHighlighting(dslHighlightStyle),
    dslLinter(mode, getCtx),
    dslCompletion(mode, getCtx),
  ];
}
