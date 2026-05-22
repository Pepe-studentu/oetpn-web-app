import React from 'react';
import { Box, Slider, Typography } from '@mui/material';
import { attachUI } from '../types';
import type { RandomizerConfigEditorProps, ValueEditorProps } from '../types';
import { renderPrimitiveInPlace } from '../_renderShared';
import type { BooleanConfig } from './boolean';

const ValueEditor: React.FC<ValueEditorProps<boolean>> = ({ value, onChange }) => (
  <label className="boolean-editor">
    <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} />
    {value ? 'True' : 'False'}
  </label>
);

const ConfigEditor: React.FC<RandomizerConfigEditorProps<BooleanConfig>> = ({ config, onChange }) => (
  <Box>
    <Typography gutterBottom>Probability of TRUE</Typography>
    <Slider
      value={config.trueProbability}
      onChange={(_, v) => onChange({ trueProbability: v as number })}
      min={0}
      max={1}
      step={0.01}
      valueLabelDisplay="on"
      valueLabelFormat={(v) => `${(v * 100).toFixed(0)}%`}
    />
    <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
      Current: {(config.trueProbability * 100).toFixed(0)}% true,{' '}
      {((1 - config.trueProbability) * 100).toFixed(0)}% false
    </Typography>
  </Box>
);

attachUI<boolean, BooleanConfig>('boolean', {
  renderInPlace: renderPrimitiveInPlace,
  renderInList: (v) => (v ? 'true' : 'false'),
  ValueEditor,
  ConfigEditor,
});
