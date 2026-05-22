import type { IRNG } from '../../../utils/rng';
import { registerType } from '../types';

export interface StringConfig {
  pool: string[];
}

registerType<string, StringConfig>({
  id: 'string',
  label: 'String',
  schema: [],
  createDefaultValue: () => '',
  format: (v) => v,
  randomizer: {
    createDefaultConfig: () => ({ pool: [] }),
    randomize: (current, config, rng: IRNG) =>
      config.pool.length > 0 ? rng.randomChoice(config.pool) : current,
  },
});
