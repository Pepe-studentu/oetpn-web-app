import React from 'react';
import { Box, TextField, Typography } from '@mui/material';
import { attachUI } from '../types';
import type { RandomizerConfigEditorProps, ValueEditorProps } from '../types';
import { renderPrimitiveInPlace } from '../_renderShared';
import type { FloatConfig } from './float';

const ValueEditor: React.FC<ValueEditorProps<number>> = ({ value, onChange, autoFocus }) => {
  const [text, setText] = React.useState(String(value));
  return (
    <input
      type="text"
      value={text}
      autoFocus={autoFocus}
      onChange={(e) => {
        const v = e.target.value;
        if (v === '' || v === '-' || v === '.' || v === '-.' || /^-?\d*\.?\d*$/.test(v)) {
          setText(v);
          if (v === '' || v === '-' || v === '.' || v === '-.') {
            onChange(0);
          } else {
            const parsed = parseFloat(v);
            if (!isNaN(parsed)) onChange(parsed);
          }
        }
      }}
    />
  );
};

const ConfigEditor: React.FC<RandomizerConfigEditorProps<FloatConfig>> = ({ config, onChange }) => {
  const [minStr, setMinStr] = React.useState(String(config.min));
  const [maxStr, setMaxStr] = React.useState(String(config.max));
  return (
    <Box>
      <TextField
        label="Minimum"
        type="text"
        fullWidth
        value={minStr}
        onChange={(e) => {
          setMinStr(e.target.value);
          const parsed = parseFloat(e.target.value);
          if (!isNaN(parsed)) onChange({ ...config, min: parsed });
        }}
        sx={{ mb: 2 }}
      />
      <TextField
        label="Maximum"
        type="text"
        fullWidth
        value={maxStr}
        onChange={(e) => {
          setMaxStr(e.target.value);
          const parsed = parseFloat(e.target.value);
          if (!isNaN(parsed)) onChange({ ...config, max: parsed });
        }}
      />
      {config.min > config.max && (
        <Typography color="error" variant="body2" sx={{ mt: 1 }}>
          Minimum must be ≤ maximum.
        </Typography>
      )}
    </Box>
  );
};

attachUI<number, FloatConfig>('float', {
  renderInPlace: renderPrimitiveInPlace,
  renderInList: (v) => String(v),
  ValueEditor,
  ConfigEditor,
});
