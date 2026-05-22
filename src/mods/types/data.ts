/**
 * Worker-safe registry entry. Imports ONLY data-side files (no JSX, no React,
 * no MUI) so it can be pulled into the simulation worker bundle.
 *
 * To register a new type, add a `<name>.ts` data file under this folder (or
 * under builtins/) and import it here.
 */

import './builtins/integer';
import './builtins/float';
import './builtins/string';
import './builtins/boolean';
import './car';
import './builtins/fuzzy';
import './result';

export {
  getType,
  requireType,
  getAllTypes,
  hasType,
  registerType,
  attachUI,
} from './types';
export type {
  TypeData,
  TypeUI,
  TypeDefinition,
  FieldSchema,
  ValueEditorProps,
  RandomizerConfigEditorProps,
  RandomizerData,
  TokenValue,
} from './types';
