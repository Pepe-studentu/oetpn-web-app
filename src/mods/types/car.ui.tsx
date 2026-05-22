import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCarSide, faBusSide, faTruckMedical, faTaxi } from '@fortawesome/free-solid-svg-icons';
import { attachUI } from './types';
import type { RandomizerConfigEditorProps, ValueEditorProps } from './types';
import {
  ModField,
  ModTextInput,
  ModTextArea,
  ModColorInput,
  ModNumberInput,
  ModCheckbox,
  ModChipList,
  ModSlider,
} from '../ui';
import type { CarValue, CarRandomizerCfg } from './car';
import './car.ui.css';

/**
 * Car type UI. Editors are built from mod-ui primitives. The only inline
 * style here is the icon color, which is per-token data (a legitimate
 * exception to the "no inline styles" rule).
 */

function pickIcon(car: CarValue) {
  if (car.isPriority) return faTruckMedical;
  if (car.isBus) return faBusSide;
  if (car.isTaxi) return faTaxi;
  return faCarSide;
}

function CarIcon({ car }: { car: CarValue }) {
  // eslint-disable-next-line no-restricted-syntax -- color is per-token data
  return <FontAwesomeIcon icon={pickIcon(car)} style={{ color: car.color, fontSize: '14px' }} />;
}

const renderInPlace = (cars: CarValue[]) => {
  if (cars.length === 0) return null;
  return (
    <div className="token-cars">
      {cars.slice(0, 4).map((car, idx) => (
        <span key={idx} className="car-icon">
          <CarIcon car={car} />
        </span>
      ))}
    </div>
  );
};

const renderInList = (car: CarValue) => {
  const targetsStr = car.targets.filter((t) => t.trim()).join(', ');
  return (
    <span className="car-list-row">
      <CarIcon car={car} />
      <span>{car.model}{targetsStr ? ': ' + targetsStr : ''}</span>
    </span>
  );
};

function ValueEditor({ value, onChange }: ValueEditorProps<CarValue>) {
  const set = <K extends keyof CarValue>(key: K, v: CarValue[K]) =>
    onChange({ ...value, [key]: v });
  return (
    <>
      <ModField label="Model">
        <ModTextInput value={value.model} onChange={(v) => set('model', v)} placeholder="e.g. Kangaroo 42" />
      </ModField>
      <ModField label="Color">
        <ModColorInput value={value.color} onChange={(v) => set('color', v)} />
      </ModField>
      <ModField label="Targets" hint="One destination per line.">
        <ModTextArea
          value={value.targets.join('\n')}
          onChange={(text) => set('targets', text.split('\n'))}
          placeholder={'exit_north\nmain_road'}
        />
      </ModField>
      <ModField label="Vehicle type">
        <ModCheckbox checked={value.isBus} onChange={(v) => set('isBus', v)} label="Bus" />
        <ModCheckbox checked={value.isTaxi} onChange={(v) => set('isTaxi', v)} label="Taxi" />
        <ModCheckbox checked={value.isPriority} onChange={(v) => set('isPriority', v)} label="Priority (ambulance)" />
      </ModField>
    </>
  );
}

function ConfigEditor({ config, onChange }: RandomizerConfigEditorProps<CarRandomizerCfg>) {
  return (
    <>
      <ModField label="Target pool" hint="Random cars draw their targets from this pool.">
        <ModChipList
          items={config.targetPool}
          onChange={(targetPool) => onChange({ ...config, targetPool })}
          placeholder="e.g. exit_north"
        />
      </ModField>
      <ModField label="Targets per car">
        <ModNumberInput
          value={config.targetCount}
          onChange={(targetCount) => onChange({ ...config, targetCount })}
          integer
        />
      </ModField>
      <ModField label="Taxi probability">
        <ModSlider
          value={config.taxiProbability}
          onChange={(taxiProbability) => onChange({ ...config, taxiProbability })}
        />
      </ModField>
      <ModField label="Bus probability">
        <ModSlider
          value={config.busProbability}
          onChange={(busProbability) => onChange({ ...config, busProbability })}
        />
      </ModField>
      <ModField
        label="Emergency probability"
        hint="Remaining probability mass goes to regular cars; the three are normalized if they exceed 100%."
      >
        <ModSlider
          value={config.emergencyProbability}
          onChange={(emergencyProbability) => onChange({ ...config, emergencyProbability })}
        />
      </ModField>
    </>
  );
}

attachUI<CarValue, CarRandomizerCfg>('car', {
  renderInPlace,
  renderInList,
  ValueEditor,
  ConfigEditor,
});
