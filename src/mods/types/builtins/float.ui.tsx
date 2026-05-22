import { attachUI } from '../types';
import type { RandomizerConfigEditorProps, ValueEditorProps } from '../types';
import { ModField, ModNumberInput, ModRow } from '../../ui';
import type { FloatConfig } from './float';

function ValueEditor({ value, onChange, autoFocus }: ValueEditorProps<number>) {
  return <ModNumberInput value={value} onChange={onChange} autoFocus={autoFocus} />;
}

function ConfigEditor({ config, onChange }: RandomizerConfigEditorProps<FloatConfig>) {
  return (
    <ModRow>
      <ModField label="Minimum">
        <ModNumberInput value={config.min} onChange={(min) => onChange({ ...config, min })} />
      </ModField>
      <ModField label="Maximum">
        <ModNumberInput value={config.max} onChange={(max) => onChange({ ...config, max })} />
      </ModField>
    </ModRow>
  );
}

attachUI<number, FloatConfig>('float', { ValueEditor, ConfigEditor });
