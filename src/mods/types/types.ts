import type { ComponentType, ReactNode } from 'react';
import type { IRNG } from '../../utils/rng';

/**
 * Mod-friendly type system. Each place/token type is split in two files:
 *
 *   <name>.ts     - worker-safe: schema, default value, randomization,
 *                   methods, format. Pure TS, no JSX. Calls registerType().
 *   <name>.ui.tsx - main-thread only: renderInPlace, renderInList,
 *                   ValueEditor, randomizer ConfigEditor. Calls attachUI().
 *
 * The UI half is OPTIONAL. A type that only bundles fields together (a
 * "Result", a "Coordinate") can skip the .ui.tsx file entirely: the registry
 * generates a schema-driven editor and renderers from `schema`.
 *
 * The split exists so the simulation worker bundle stays free of React/MUI
 * (and Vite's react-refresh injection, which references `window`).
 */

export type TokenValue = unknown;

export interface FieldSchema {
  name: string;
  /** A registered type id (e.g. 'string'), or 'any' for free-form. */
  type: string;
  /** Human-readable label; defaults to `name` in generated editors. */
  label?: string;
}

export interface ValueEditorProps<TValue = TokenValue> {
  value: TValue;
  onChange: (value: TValue) => void;
  autoFocus?: boolean;
}

export interface RandomizerConfigEditorProps<TConfig = unknown> {
  config: TConfig;
  onChange: (config: TConfig) => void;
}

export interface RandomizerData<TValue = TokenValue, TConfig = unknown> {
  createDefaultConfig: () => TConfig;
  randomize: (currentValue: TValue, config: TConfig, rng: IRNG) => TValue;
}

/**
 * Data-only part of a type definition, fully populated. Safe to import from
 * the worker. `createDefaultValue` and `format` are always present here
 * because registerType() fills in schema-derived defaults when omitted.
 */
export interface TypeData<TValue = TokenValue, TConfig = unknown> {
  id: string;
  label: string;
  schema: FieldSchema[];
  createDefaultValue: () => TValue;
  format: (value: TValue) => string;
  methods?: Record<string, (value: TValue, ...args: unknown[]) => unknown>;
  randomizer?: RandomizerData<TValue, TConfig>;
  description?: string;
}

/**
 * What a mod author actually passes to registerType(). `createDefaultValue`
 * and `format` are optional: when omitted they are generated from `schema`.
 */
export type TypeDataInput<TValue = TokenValue, TConfig = unknown> =
  Omit<TypeData<TValue, TConfig>, 'createDefaultValue' | 'format'> & {
    createDefaultValue?: () => TValue;
    format?: (value: TValue) => string;
  };

/**
 * UI-only part of a type definition. Every field is optional — a type can
 * attach just the pieces it wants to customize and let the rest fall back
 * to schema-driven defaults.
 */
export interface TypeUI<TValue = TokenValue, TConfig = unknown> {
  renderInPlace?: (values: TValue[]) => ReactNode;
  renderInList?: (value: TValue) => ReactNode;
  ValueEditor?: ComponentType<ValueEditorProps<TValue>>;
  /** Editor for the randomizer config. Required if a randomizer is defined. */
  ConfigEditor?: ComponentType<RandomizerConfigEditorProps<TConfig>>;
}

export type TypeDefinition<TValue = TokenValue, TConfig = unknown> =
  TypeData<TValue, TConfig> & TypeUI<TValue, TConfig>;

const registry = new Map<string, TypeDefinition>();
const orderedIds: string[] = [];

/** Build a default token value from a schema (each field gets its type's default). */
function schemaDefaultValue(schema: FieldSchema[]): () => TokenValue {
  return () => {
    if (schema.length === 0) return null;
    const obj: Record<string, unknown> = {};
    for (const f of schema) {
      const fieldType = registry.get(f.type);
      obj[f.name] = fieldType ? fieldType.createDefaultValue() : null;
    }
    return obj;
  };
}

/** Build a default plain-text formatter from a schema. */
function schemaFormat(schema: FieldSchema[]): (value: TokenValue) => string {
  return (value) => {
    if (value === null || value === undefined) return '';
    if (typeof value !== 'object') return String(value);
    const obj = value as Record<string, unknown>;
    return schema
      .map((f) => {
        const ft = registry.get(f.type);
        const fv = obj[f.name];
        const formatted = ft ? ft.format(fv) : String(fv);
        return `${f.label ?? f.name}: ${formatted}`;
      })
      .join(', ');
  };
}

export function registerType<TValue, TConfig>(input: TypeDataInput<TValue, TConfig>): void {
  const data: TypeData = {
    ...input,
    createDefaultValue: input.createDefaultValue ?? schemaDefaultValue(input.schema),
    format: (input.format ?? schemaFormat(input.schema)) as (value: TokenValue) => string,
  } as TypeData;

  const existing = registry.get(data.id);
  if (existing) {
    Object.assign(existing, data);
  } else {
    orderedIds.push(data.id);
    registry.set(data.id, data as unknown as TypeDefinition);
  }
}

export function attachUI<TValue, TConfig>(id: string, ui: Partial<TypeUI<TValue, TConfig>>): void {
  const existing = registry.get(id);
  if (!existing) {
    console.warn(`[TypeRegistry] attachUI called for unknown type '${id}'. Did you forget to register its data file?`);
    return;
  }
  Object.assign(existing, ui);
}

export function getType(id: string): TypeDefinition | undefined {
  return registry.get(id);
}

export function requireType(id: string): TypeDefinition {
  const t = registry.get(id);
  if (!t) throw new Error(`[TypeRegistry] Unknown type id: '${id}'.`);
  return t;
}

export function getAllTypes(): TypeDefinition[] {
  return orderedIds.map((id) => registry.get(id)!).filter(Boolean);
}

export function hasType(id: string): boolean {
  return registry.has(id);
}
