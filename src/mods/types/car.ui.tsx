import React from 'react';
import {
  Box,
  Button,
  Chip,
  Slider,
  TextField,
  Typography,
} from '@mui/material';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCarSide, faBusSide, faTruckMedical, faTaxi } from '@fortawesome/free-solid-svg-icons';
import { attachUI } from './types';
import type { RandomizerConfigEditorProps, ValueEditorProps } from './types';
import type { CarValue, CarRandomizerCfg } from './car';
import '../../components/properties/CarTokenEditor.css';

function pickIcon(car: CarValue) {
  if (car.isPriority) return faTruckMedical;
  if (car.isBus) return faBusSide;
  if (car.isTaxi) return faTaxi;
  return faCarSide;
}

function CarIcon({ car, fontSize = 14 }: { car: CarValue; fontSize?: number }) {
  return (
    <FontAwesomeIcon icon={pickIcon(car)} style={{ color: car.color, fontSize: `${fontSize}px` }} />
  );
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
    <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
      <CarIcon car={car} />
      <span>{car.model}{targetsStr ? ': ' + targetsStr : ''}</span>
    </span>
  );
};

const ValueEditor: React.FC<ValueEditorProps<CarValue>> = ({ value, onChange }) => {
  const setField = <K extends keyof CarValue>(field: K, v: CarValue[K]) =>
    onChange({ ...value, [field]: v });
  return (
    <div className="car-token-editor">
      <div className="field">
        <label>Model:</label>
        <input
          type="text"
          value={value.model}
          onChange={(e) => setField('model', e.target.value)}
          placeholder="e.g., BMW, Bus, Taxi"
        />
      </div>
      <div className="field">
        <label>Color:</label>
        <div className="color-input-group">
          <input
            type="color"
            value={value.color.startsWith('#') ? value.color : '#000000'}
            onChange={(e) => setField('color', e.target.value)}
          />
          <input
            type="text"
            value={value.color}
            onChange={(e) => setField('color', e.target.value)}
            placeholder="#000000 or hsl(...)"
          />
        </div>
      </div>
      <div className="field">
        <label>Targets (one per line):</label>
        <textarea
          rows={3}
          value={value.targets.join('\n')}
          onChange={(e) => setField('targets', e.target.value.split('\n'))}
          placeholder="exit_north&#10;main_road&#10;destination"
        />
      </div>
      <div className="field checkboxes">
        <label>
          <input type="checkbox" checked={value.isBus} onChange={(e) => setField('isBus', e.target.checked)} />
          Bus 🚌
        </label>
        <label>
          <input type="checkbox" checked={value.isTaxi} onChange={(e) => setField('isTaxi', e.target.checked)} />
          Taxi 🚕
        </label>
        <label>
          <input type="checkbox" checked={value.isPriority} onChange={(e) => setField('isPriority', e.target.checked)} />
          Priority (Ambulance) 🚑
        </label>
      </div>
    </div>
  );
};

const ConfigEditor: React.FC<RandomizerConfigEditorProps<CarRandomizerCfg>> = ({ config, onChange }) => {
  const [newTarget, setNewTarget] = React.useState('');
  const [targetCountStr, setTargetCountStr] = React.useState(String(config.targetCount));
  const probabilitySum = config.taxiProbability + config.busProbability + config.emergencyProbability;
  const regular = Math.max(0, 1 - probabilitySum);
  const needsNormalization = probabilitySum > 1;

  const addTarget = () => {
    const trimmed = newTarget.trim();
    if (!trimmed) return;
    onChange({ ...config, targetPool: [...config.targetPool, trimmed] });
    setNewTarget('');
  };

  return (
    <Box>
      <Typography variant="subtitle2" gutterBottom>Target Pool</Typography>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 2, minHeight: '40px' }}>
        {config.targetPool.map((t, idx) => (
          <Chip
            key={`${t}-${idx}`}
            label={t}
            onDelete={() => onChange({ ...config, targetPool: config.targetPool.filter((_, i) => i !== idx) })}
            size="small"
          />
        ))}
      </Box>
      <Box sx={{ display: 'flex', gap: 1, mb: 3 }}>
        <TextField
          label="Add Target"
          fullWidth
          value={newTarget}
          onChange={(e) => setNewTarget(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') addTarget(); }}
          placeholder="e.g., exit_north"
          size="small"
        />
        <Button variant="outlined" onClick={addTarget} disabled={!newTarget.trim()}>Add</Button>
      </Box>
      <TextField
        label="Target Count"
        fullWidth
        value={targetCountStr}
        onChange={(e) => {
          setTargetCountStr(e.target.value);
          const parsed = parseInt(e.target.value, 10);
          if (!isNaN(parsed) && parsed >= 0) onChange({ ...config, targetCount: parsed });
        }}
        helperText="Number of targets to pick (with replacement)"
        sx={{ mb: 3 }}
      />

      <Typography variant="subtitle2" gutterBottom>Taxi Probability</Typography>
      <Slider
        value={config.taxiProbability}
        onChange={(_, v) => onChange({ ...config, taxiProbability: v as number })}
        min={0} max={1} step={0.01}
        valueLabelDisplay="on" valueLabelFormat={(v) => `${(v * 100).toFixed(0)}%`}
        sx={{ mb: 2 }}
      />

      <Typography variant="subtitle2" gutterBottom>Bus Probability</Typography>
      <Slider
        value={config.busProbability}
        onChange={(_, v) => onChange({ ...config, busProbability: v as number })}
        min={0} max={1} step={0.01}
        valueLabelDisplay="on" valueLabelFormat={(v) => `${(v * 100).toFixed(0)}%`}
        sx={{ mb: 2 }}
      />

      <Typography variant="subtitle2" gutterBottom>Emergency Probability</Typography>
      <Slider
        value={config.emergencyProbability}
        onChange={(_, v) => onChange({ ...config, emergencyProbability: v as number })}
        min={0} max={1} step={0.01}
        valueLabelDisplay="on" valueLabelFormat={(v) => `${(v * 100).toFixed(0)}%`}
        sx={{ mb: 2 }}
      />

      <Box sx={{ mt: 2, p: 2, bgcolor: needsNormalization ? '#fff3e0' : '#f5f5f5', borderRadius: 1 }}>
        <Typography variant="subtitle2" gutterBottom>
          Regular Car Probability: {(regular * 100).toFixed(0)}%
        </Typography>
        {needsNormalization && (
          <Typography variant="body2" color="warning.main" sx={{ mt: 1 }}>
            ⚠️ Sum of probabilities exceeds 100% — will be normalized at simulation time.
          </Typography>
        )}
      </Box>
    </Box>
  );
};

attachUI<CarValue, CarRandomizerCfg>('car', {
  renderInPlace,
  renderInList,
  ValueEditor,
  ConfigEditor,
});
