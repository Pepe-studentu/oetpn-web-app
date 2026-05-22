/**
 * DslEditor — a small CodeMirror 6 editor for the OETPN expression DSL.
 *
 * Used for both guard conditions and Expression activation bodies. Gives
 * syntax highlighting, live error squiggles (via the real parser), bracket
 * matching, and disables the browser spellchecker (whose squiggles on
 * identifiers like `gcd` were misleading).
 */

import { useEffect, useRef } from 'react';
import { EditorView, keymap, placeholder as cmPlaceholder } from '@codemirror/view';
import { EditorState } from '@codemirror/state';
import { bracketMatching } from '@codemirror/language';
import { defaultKeymap, historyKeymap } from '@codemirror/commands';
import { minimalSetup } from 'codemirror';
import { dslExtensions } from './dslLanguage';
import './DslEditor.css';

interface DslEditorProps {
  value: string;
  onChange: (value: string) => void;
  mode: 'condition' | 'activation';
  /** Registered type id of each input place; index 0 is `$1`. */
  inputTypes: string[];
  /** Number of output places (for `$outN` checks/completion). */
  outputCount: number;
  /** Minimum editor height, e.g. '4.5rem'. */
  minHeight?: string;
  placeholder?: string;
  onBlur?: () => void;
  id?: string;
  autoFocus?: boolean;
}

const editorTheme = EditorView.theme({
  '&': {
    fontSize: '13px',
    border: '1px solid var(--border-color, #ccc)',
    borderRadius: '4px',
    backgroundColor: '#fff',
  },
  '&.cm-focused': {
    outline: '2px solid #2563eb',
    outlineOffset: '-1px',
  },
  '.cm-content': {
    fontFamily: 'monospace',
    padding: '6px 8px',
  },
  '.cm-scroller': { overflow: 'visible' },
});

export default function DslEditor({
  value,
  onChange,
  mode,
  inputTypes,
  outputCount,
  minHeight = '4.5rem',
  placeholder,
  onBlur,
  id,
  autoFocus = false,
}: DslEditorProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);

  // Keep callbacks and analysis context fresh without rebuilding the editor.
  const onChangeRef = useRef(onChange);
  const onBlurRef = useRef(onBlur);
  const ctxRef = useRef({ inputTypes, outputCount });
  onChangeRef.current = onChange;
  onBlurRef.current = onBlur;
  ctxRef.current = { inputTypes, outputCount };

  // Build the editor once (per mode). `value` and `placeholder` are read at
  // construction; later `value` changes are synced by the effect below.
  const initialValueRef = useRef(value);
  useEffect(() => {
    if (!hostRef.current) return;

    const view = new EditorView({
      parent: hostRef.current,
      state: EditorState.create({
        doc: initialValueRef.current,
        extensions: [
          minimalSetup,
          keymap.of([...defaultKeymap, ...historyKeymap]),
          bracketMatching(),
          EditorView.lineWrapping,
          editorTheme,
          EditorView.theme({ '.cm-content': { minHeight } }),
          ...(placeholder ? [cmPlaceholder(placeholder)] : []),
          // Browser spellcheck/autocorrect are misleading on DSL code.
          EditorView.contentAttributes.of({
            spellcheck: 'false',
            autocapitalize: 'off',
            autocorrect: 'off',
            'aria-label': mode === 'activation' ? 'Expression editor' : 'Condition editor',
          }),
          ...dslExtensions(mode, () => ctxRef.current),
          EditorView.updateListener.of((u) => {
            if (u.docChanged) onChangeRef.current(u.state.doc.toString());
          }),
          EditorView.domEventHandlers({
            blur: () => { onBlurRef.current?.(); },
          }),
        ],
      }),
    });
    viewRef.current = view;
    if (id) view.dom.id = id;
    if (autoFocus) view.focus();

    return () => { view.destroy(); viewRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  // Sync external value changes (e.g. parent reset / switching selection).
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    if (view.state.doc.toString() !== value) {
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: value },
      });
    }
  }, [value]);

  return <div ref={hostRef} className="dsl-editor" />;
}
