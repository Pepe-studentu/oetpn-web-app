import type { IRNG } from '../../../utils/rng';
import { registerType } from '../types';

export interface FloatConfig {
  min: number;
  max: number;
}

registerType<number, FloatConfig>({
  id: 'float',
  label: 'Float',
  schema: [],
  createDefaultValue: () => 0,
  format: (v) => String(v),
  randomizer: {
    createDefaultConfig: () => ({ min: 0, max: 1 }),
    randomize: (_current, config, rng: IRNG) => rng.randomFloat(config.min, config.max),
  },
});
