import type { IRNG } from '../../../utils/rng';
import { registerType } from '../types';

export interface BooleanConfig {
  trueProbability: number;
}

registerType<boolean, BooleanConfig>({
  id: 'boolean',
  label: 'Boolean',
  schema: [],
  createDefaultValue: () => false,
  format: (v) => (v ? 'true' : 'false'),
  randomizer: {
    createDefaultConfig: () => ({ trueProbability: 0.5 }),
    randomize: (_current, config, rng: IRNG) => rng.randomBool(config.trueProbability),
  },
});
