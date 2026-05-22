import { attachUI } from '../types';
import type { RandomizerConfigEditorProps, ValueEditorProps } from '../types';
import { ModField, ModNumberInput, ModRow } from '../../ui';
import type { IntegerConfig } from './integer';

function ValueEditor({ value, onChange, autoFocus }: ValueEditorProps<number>) {
  return <ModNumberInput value={value} onChange={onChange} integer autoFocus={autoFocus} />;
}

function ConfigEditor({ config, onChange }: RandomizerConfigEditorProps<IntegerConfig>) {
  return (
    <ModRow>
      <ModField label="Minimum">
        <ModNumberInput value={config.min} onChange={(min) => onChange({ ...config, min })} integer />
      </ModField>
      <ModField label="Maximum">
        <ModNumberInput value={config.max} onChange={(max) => onChange({ ...config, max })} integer />
      </ModField>
    </ModRow>
  );
}

attachUI<number, IntegerConfig>('integer', { ValueEditor, ConfigEditor });
