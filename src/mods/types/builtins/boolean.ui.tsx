import { attachUI } from '../types';
import type { RandomizerConfigEditorProps, ValueEditorProps } from '../types';
import { ModField, ModCheckbox, ModSlider } from '../../ui';
import type { BooleanConfig } from './boolean';

function ValueEditor({ value, onChange }: ValueEditorProps<boolean>) {
  return <ModCheckbox checked={value} onChange={onChange} label={value ? 'True' : 'False'} />;
}

function ConfigEditor({ config, onChange }: RandomizerConfigEditorProps<BooleanConfig>) {
  return (
    <ModField label="Probability of TRUE">
      <ModSlider
        value={config.trueProbability}
        onChange={(trueProbability) => onChange({ trueProbability })}
      />
    </ModField>
  );
}

attachUI<boolean, BooleanConfig>('boolean', { ValueEditor, ConfigEditor });
