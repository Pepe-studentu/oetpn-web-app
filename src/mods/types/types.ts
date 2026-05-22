import type { ComponentType, ReactNode } from 'react';
import type { IRNG } from '../../utils/rng';

/**
 * Mod-friendly type system. Each place/token type is split in two files:
 *
 *   <name>/data.ts  - worker-safe: schema, default value, randomization,
 *                     methods, format. Pure TS, no JSX.
 *   <name>/ui.tsx   - main-thread only: renderInPlace, renderInList,
 *                     ValueEditor, randomizer ConfigEditor.
 *
 * data.ts calls registerType(...); ui.tsx calls attachUI(...).
 *
 * This split exists so the simulation worker bundle stays free of React/MUI
 * (and Vite's react-refresh injection, which references `window`).
 */

export type TokenValue = unknown;

export interface FieldSchema {
  name: string;
  /** A registered type id, or 'any' for free-form. Used by the DSL later. */
  type: string;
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
 * Data-only part of a type definition. Safe to import from the worker.
 */
export interface TypeData<TValue = TokenValue, TConfig = unknown> {
  /** Stable id used in saved nets (e.g. 'integer', 'car'). */
  id: string;
  /** Human-readable label for the place-type dropdown. */
  label: string;
  /** Schema for composite types. Empty array for primitives. */
  schema: FieldSchema[];
  /** Default token value when adding a new token to a place of this type. */
  createDefaultValue: () => TValue;
  /** Plain-text formatter for logs / fallbacks. */
  format: (value: TValue) => string;
  /** Optional methods callable from the DSL (Pillar C). */
  methods?: Record<string, (value: TValue, ...args: unknown[]) => unknown>;
  /** Optional randomizer (data side only). UI is attached separately. */
  randomizer?: RandomizerData<TValue, TConfig>;
  /** Optional description shown in the type dropdown tooltip. */
  description?: string;
}

/**
 * UI-only part of a type definition. Attached by the type's ui.tsx file.
 * Importing UI code from worker bundles is forbidden (React/MUI/JSX).
 */
export interface TypeUI<TValue = TokenValue, TConfig = unknown> {
  /** Render the token list inside a place's circle (canvas). */
  renderInPlace: (values: TValue[]) => ReactNode;
  /** Render a single token in the token list editor (right panel). */
  renderInList: (value: TValue) => ReactNode;
  /** Right-panel editor for a single token value. */
  ValueEditor: ComponentType<ValueEditorProps<TValue>>;
  /** Editor for the randomizer config. Required if randomizer is defined. */
  ConfigEditor?: ComponentType<RandomizerConfigEditorProps<TConfig>>;
}

export type TypeDefinition<TValue = TokenValue, TConfig = unknown> =
  TypeData<TValue, TConfig> & Partial<TypeUI<TValue, TConfig>>;

const registry = new Map<string, TypeDefinition>();
const orderedIds: string[] = [];

export function registerType<TValue, TConfig>(data: TypeData<TValue, TConfig>): void {
  const existing = registry.get(data.id);
  if (existing) {
    Object.assign(existing, data);
  } else {
    orderedIds.push(data.id);
    registry.set(data.id, data as unknown as TypeDefinition);
  }
}

export function attachUI<TValue, TConfig>(id: string, ui: TypeUI<TValue, TConfig>): void {
  const existing = registry.get(id);
  if (!existing) {
    console.warn(`[TypeRegistry] attachUI called for unknown type '${id}'. Did you forget to register its data file?`);
    registry.set(id, ui as unknown as TypeDefinition);
    orderedIds.push(id);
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
