import { registerType } from '../types';

/**
 * Placeholder fuzzy type. Real fuzzy logic will arrive when authored as a
 * full mod against the eventual DSL (Pillar C). For now this just keeps the
 * slot alive so old saved nets still load.
 */
registerType<unknown, never>({
  id: 'fuzzy',
  label: 'Fuzzy (placeholder)',
  schema: [],
  createDefaultValue: () => null,
  format: () => 'Fuzzy token',
});
