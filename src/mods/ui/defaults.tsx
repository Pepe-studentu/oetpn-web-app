import type { ComponentType, ReactNode } from 'react';
import { getType } from '../types/data';
import type { FieldSchema, ValueEditorProps } from '../types/types';
import { ModField } from './primitives';

/**
 * Schema-driven default UI.
 *
 * A type that only declares a `schema` (no .ui.tsx file) gets a working
 * editor and renderers for free, generated here. Custom UI attached via
 * attachUI() always takes precedence.
 */

// ---------------------------------------------------------------------------
// Schema-driven editor
// ---------------------------------------------------------------------------

/** Editor that renders one labelled control per schema field. */
export function SchemaEditor({ schema, value, onChange }: {
  schema: FieldSchema[];
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  const obj = (value && typeof value === 'object') ? (value as Record<string, unknown>) : {};
  return (
    <div className="mod-schema-editor">
      {schema.map((field) => {
        const FieldEditor = resolveValueEditor(field.type);
        return (
          <ModField key={field.name} label={field.label ?? field.name}>
            <FieldEditor
              value={obj[field.name]}
              onChange={(fieldValue) => onChange({ ...obj, [field.name]: fieldValue })}
            />
          </ModField>
        );
      })}
    </div>
  );
}

/** Shown when a type has neither a custom editor nor a usable schema. */
const FallbackEditor: ComponentType<ValueEditorProps> = () => (
  <div className="mod-fallback-editor">No editor available for this type.</div>
);

const editorCache = new Map<string, ComponentType<ValueEditorProps>>();

/**
 * Resolve the editor component for a type id: the type's own ValueEditor if
 * it attached one, otherwise a schema-driven editor, otherwise a fallback.
 */
export function resolveValueEditor(typeId: string): ComponentType<ValueEditorProps> {
  const def = getType(typeId);
  if (def?.ValueEditor) return def.ValueEditor as ComponentType<ValueEditorProps>;

  const cached = editorCache.get(typeId);
  if (cached) return cached;

  const schema = def?.schema ?? [];
  const Editor: ComponentType<ValueEditorProps> = (props) =>
    schema.length > 0
      ? <SchemaEditor schema={schema} value={props.value} onChange={props.onChange} />
      : <FallbackEditor {...props} />;
  Editor.displayName = `SchemaEditor(${typeId})`;
  editorCache.set(typeId, Editor);
  return Editor;
}

// ---------------------------------------------------------------------------
// Schema-driven renderers
// ---------------------------------------------------------------------------

const MAX_INPLACE_CHARS = 8;

/** Render tokens inside a place circle: value if one, dots if many. */
export function resolveInPlace(typeId: string): (values: unknown[]) => ReactNode {
  const def = getType(typeId);
  if (def?.renderInPlace) return def.renderInPlace;

  return (values: unknown[]) => {
    if (values.length === 0) return null;
    if (values.length === 1) {
      const text = def ? def.format(values[0]) : String(values[0]);
      const shown = text.length > MAX_INPLACE_CHARS
        ? text.slice(0, MAX_INPLACE_CHARS - 1) + '…'
        : text;
      return <div className="token-value">{shown}</div>;
    }
    const dots = Math.min(4, values.length);
    return (
      <div className="token-dots">
        {Array.from({ length: dots }).map((_, i) => (
          <span key={i} className="dot" />
        ))}
      </div>
    );
  };
}

/** Render a single token in the right-panel token list. */
export function resolveInList(typeId: string): (value: unknown) => ReactNode {
  const def = getType(typeId);
  if (def?.renderInList) return def.renderInList;
  return (value: unknown) => (def ? def.format(value) : String(value));
}
