import React from 'react';
import { Box, Button, Chip, TextField, Typography } from '@mui/material';
import { attachUI } from '../types';
import type { RandomizerConfigEditorProps, ValueEditorProps } from '../types';
import { renderPrimitiveInPlace } from '../_renderShared';
import type { StringConfig } from './string';

const ValueEditor: React.FC<ValueEditorProps<string>> = ({ value, onChange, autoFocus }) => (
  <input
    type="text"
    value={value}
    autoFocus={autoFocus}
    onChange={(e) => onChange(e.target.value)}
  />
);

const ConfigEditor: React.FC<RandomizerConfigEditorProps<StringConfig>> = ({ config, onChange }) => {
  const [draft, setDraft] = React.useState('');
  const addToPool = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    onChange({ pool: [...config.pool, trimmed] });
    setDraft('');
  };
  return (
    <Box>
      <Typography variant="subtitle2" gutterBottom>String Pool</Typography>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 2, minHeight: '40px' }}>
        {config.pool.map((s, idx) => (
          <Chip
            key={`${s}-${idx}`}
            label={s}
            onDelete={() => onChange({ pool: config.pool.filter((_, i) => i !== idx) })}
            size="small"
          />
        ))}
      </Box>
      <TextField
        label="Add string to pool"
        type="text"
        fullWidth
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            addToPool();
          }
        }}
        sx={{ mb: 2 }}
      />
      <Button onClick={addToPool} variant="outlined" fullWidth sx={{ textTransform: 'none' }}>
        Add to Pool
      </Button>
      {config.pool.length === 0 && (
        <Typography color="error" variant="body2" sx={{ mt: 1 }}>
          String pool cannot be empty.
        </Typography>
      )}
    </Box>
  );
};

attachUI<string, StringConfig>('string', {
  renderInPlace: renderPrimitiveInPlace,
  renderInList: (v) => v,
  ValueEditor,
  ConfigEditor,
});
