/**
 * Main-thread Type Registry entry. Loads all data + UI side-effect imports.
 *
 * Importing this from a Web Worker is unsafe — JSX files trigger Vite's
 * react-refresh injection which references `window`. Workers should import
 * `./data` instead.
 */

// Data first, so attachUI can find each type already registered.
import './data';

// UI augmentations (main thread only).
import './builtins/integer.ui';
import './builtins/float.ui';
import './builtins/string.ui';
import './builtins/boolean.ui';
import './car.ui';
import './builtins/fuzzy.ui';

export * from './data';
