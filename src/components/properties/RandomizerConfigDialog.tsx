import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Box,
  Typography,
} from '@mui/material';
import type { PlaceData, RandomizerConfig } from '../../types';
import { getType } from '../../mods/types';

interface RandomizerConfigDialogProps {
  open: boolean;
  onClose: () => void;
  place: PlaceData;
  onSave: (config: RandomizerConfig) => void;
}

const RandomizerConfigDialog: React.FC<RandomizerConfigDialogProps> = ({
  open,
  onClose,
  place,
  onSave,
}) => {
  const typeDef = getType(place.type);
  const randomizer = typeDef?.randomizer;
  const ConfigEditor = typeDef?.ConfigEditor;

  const buildInitial = (): Record<string, unknown> => {
    if (place.randomizerConfig && place.randomizerConfig.type === place.type) {
      const { type: _t, ...rest } = place.randomizerConfig;
      return rest;
    }
    return randomizer ? (randomizer.createDefaultConfig() as Record<string, unknown>) : {};
  };

  const [config, setConfig] = useState<Record<string, unknown>>(buildInitial);

  useEffect(() => {
    if (open) setConfig(buildInitial());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, place.id, place.type]);

  const handleSave = () => {
    onSave({ type: place.type, ...config } as RandomizerConfig);
    onClose();
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Configure Randomizer — {typeDef?.label ?? place.type}</DialogTitle>
      <DialogContent>
        <Box sx={{ pt: 2 }}>
          {ConfigEditor ? (
            <ConfigEditor
              config={config}
              onChange={(c: unknown) => setConfig(c as Record<string, unknown>)}
            />
          ) : (
            <Typography color="text.secondary">
              Randomization is not supported for type "{place.type}".
            </Typography>
          )}
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} sx={{ textTransform: 'none' }}>Cancel</Button>
        <Button
          onClick={handleSave}
          variant="contained"
          disabled={!ConfigEditor}
          sx={{ textTransform: 'none' }}
        >
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default RandomizerConfigDialog;
