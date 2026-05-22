/**
 * Main-thread Type Registry entry. Loads all data + UI side-effect imports.
 *
 * Importing this from a Web Worker is unsafe — JSX files trigger Vite's
 * react-refresh injection which references `window`. Workers should import
 * `./data` instead.
 */

// Data first, so attachUI can find each type already registered.
import './data';

// UI augmentations (main thread only). A type with no .ui.tsx file falls
// back to the schema-driven editor and renderers — see src/mods/ui/.
import './builtins/integer.ui';
import './builtins/float.ui';
import './builtins/string.ui';
import './builtins/boolean.ui';
import './car.ui';
// fuzzy has no .ui.tsx — it uses the schema-driven defaults.

export * from './data';
