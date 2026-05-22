import { attachUI } from '../types';
import type { RandomizerConfigEditorProps, ValueEditorProps } from '../types';
import { ModField, ModTextInput, ModChipList } from '../../ui';
import type { StringConfig } from './string';

function ValueEditor({ value, onChange, autoFocus }: ValueEditorProps<string>) {
  return <ModTextInput value={value} onChange={onChange} autoFocus={autoFocus} />;
}

function ConfigEditor({ config, onChange }: RandomizerConfigEditorProps<StringConfig>) {
  return (
    <ModField label="String pool" hint="Random tokens are picked from this pool.">
      <ModChipList
        items={config.pool}
        onChange={(pool) => onChange({ pool })}
        placeholder="add a string"
      />
    </ModField>
  );
}

attachUI<string, StringConfig>('string', { ValueEditor, ConfigEditor });
