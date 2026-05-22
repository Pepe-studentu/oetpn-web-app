import type { IRNG } from '../../../utils/rng';
import { registerType } from '../types';

export interface IntegerConfig {
  min: number;
  max: number;
}

registerType<number, IntegerConfig>({
  id: 'integer',
  label: 'Integer',
  schema: [],
  createDefaultValue: () => 0,
  format: (v) => String(v),
  randomizer: {
    createDefaultConfig: () => ({ min: 0, max: 100 }),
    randomize: (_current: number, config: IntegerConfig, rng: IRNG) =>
      rng.randomInt(config.min, config.max),
  },
});
