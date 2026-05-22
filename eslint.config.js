import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
  },
  {
    // Type-mod UI files should be content-focused: compose mod-ui primitives,
    // never write presentation inline. Styling belongs in CSS / primitives.
    // The one accepted exception is per-token data (e.g. a car's color) —
    // add an `eslint-disable-next-line no-restricted-syntax` comment there.
    files: ['src/mods/**/*.tsx'],
    rules: {
      // Mod type files register via side effect (attachUI/registerType) and
      // intentionally do not export their components — fast-refresh export
      // purity does not apply to them.
      'react-refresh/only-export-components': 'off',
      'no-restricted-syntax': ['warn',
        {
          selector: "JSXAttribute[name.name='style']",
          message: 'Avoid inline styles in mod files. Use a mod-ui primitive or a CSS class instead. (Per-token data such as a color is the only exception.)',
        },
        {
          selector: "JSXAttribute[name.name='sx']",
          message: 'Avoid MUI sx props in mod files. Use a mod-ui primitive or a CSS class instead.',
        },
      ],
    },
  },
])
