import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Slider,
  Typography,
  Box,
  Chip,
} from '@mui/material';
import type { PlaceData, RandomizerConfig } from '../../types';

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
  // Local state for form fields (text inputs for numeric values)
  const [intMin, setIntMin] = useState('0');
  const [intMax, setIntMax] = useState('100');
  const [floatMin, setFloatMin] = useState('0.0');
  const [floatMax, setFloatMax] = useState('1.0');
  const [trueProbability, setTrueProbability] = useState(0.5);

  // Car-specific state
  const [targetPool, setTargetPool] = useState<string[]>([]);
  const [targetCount, setTargetCount] = useState('3');
  const [newTarget, setNewTarget] = useState('');
  const [taxiProbability, setTaxiProbability] = useState(0);
  const [busProbability, setBusProbability] = useState(0);
  const [emergencyProbability, setEmergencyProbability] = useState(0);

  // String-specific state
  const [stringPool, setStringPool] = useState<string[]>([]);
  const [newString, setNewString] = useState('');

  // Validation state
  const [hasError, setHasError] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Initialize from place.randomizerConfig
  useEffect(() => {
    if (place.randomizerConfig) {
      const config = place.randomizerConfig;
      switch (config.type) {
        case 'integer':
          setIntMin(String(config.min));
          setIntMax(String(config.max));
          break;
        case 'float':
          setFloatMin(String(config.min));
          setFloatMax(String(config.max));
          break;
        case 'boolean':
          setTrueProbability(config.trueProbability);
          break;
        case 'car':
          setTargetPool(config.targetPool);
          setTargetCount(String(config.targetCount));
          setTaxiProbability(config.taxiProbability);
          setBusProbability(config.busProbability);
          setEmergencyProbability(config.emergencyProbability);
          break;
        case 'string':
          setStringPool(config.pool);
          break;
      }
    } else {
      // Set defaults based on place type
      if (place.type === 'integer') {
        setIntMin('0');
        setIntMax('100');
      } else if (place.type === 'float') {
        setFloatMin('0.0');
        setFloatMax('1.0');
      } else if (place.type === 'boolean') {
        setTrueProbability(0.5);
      } else if (place.type === 'car') {
        setTargetPool([]);
        setTargetCount('3');
        setTaxiProbability(0);
        setBusProbability(0);
        setEmergencyProbability(0);
      } else if (place.type === 'string') {
        setStringPool([]);
      }
    }
    setHasError(false);
    setErrorMessage('');
    setNewTarget('');
    setNewString('');
  }, [place.randomizerConfig, place.type, open]);

  const handleAddTarget = () => {
    const trimmed = newTarget.trim();
    if (trimmed) {
      setTargetPool([...targetPool, trimmed]);
      setNewTarget('');
    }
  };

  const handleRemoveTarget = (index: number) => {
    setTargetPool(targetPool.filter((_, i) => i !== index));
  };

  const handleAddString = () => {
    const trimmed = newString.trim();
    if (trimmed) {
      setStringPool([...stringPool, trimmed]);
      setNewString('');
    }
  };

  const handleRemoveString = (index: number) => {
    setStringPool(stringPool.filter((_, i) => i !== index));
  };

  // Calculate regular probability
  const regularProbability = Math.max(0, 1 - taxiProbability - busProbability - emergencyProbability);
  const probabilitySum = taxiProbability + busProbability + emergencyProbability;
  const needsNormalization = probabilitySum > 1;

  const handleSave = () => {
    let config: RandomizerConfig;

    switch (place.type) {
      case 'integer': {
        // Parse with defaults: min=0, max=10
        const parsedMin = intMin.trim() === '' ? 0 : parseInt(intMin);
        const parsedMax = intMax.trim() === '' ? 10 : parseInt(intMax);

        // Validate after parsing
        if (isNaN(parsedMin) || isNaN(parsedMax)) {
          setHasError(true);
          setErrorMessage('Please enter valid numbers');
          return;
        }

        if (parsedMin > parsedMax) {
          setHasError(true);
          setErrorMessage('Minimum must be less than or equal to maximum');
          return;
        }

        config = { type: 'integer', min: parsedMin, max: parsedMax };
        break;
      }
      case 'float': {
        // Parse with defaults: min=0, max=10
        const parsedMin = floatMin.trim() === '' ? 0 : parseFloat(floatMin);
        const parsedMax = floatMax.trim() === '' ? 10 : parseFloat(floatMax);

        // Validate after parsing
        if (isNaN(parsedMin) || isNaN(parsedMax)) {
          setHasError(true);
          setErrorMessage('Please enter valid numbers');
          return;
        }

        if (parsedMin > parsedMax) {
          setHasError(true);
          setErrorMessage('Minimum must be less than or equal to maximum');
          return;
        }

        config = { type: 'float', min: parsedMin, max: parsedMax };
        break;
      }
      case 'boolean':
        config = { type: 'boolean', trueProbability };
        break;
      case 'car': {
        // Parse target count with default
        const parsedCount = targetCount.trim() === '' ? 0 : parseInt(targetCount);

        if (isNaN(parsedCount) || parsedCount < 0) {
          setHasError(true);
          setErrorMessage('Target count must be a non-negative number');
          return;
        }

        config = {
          type: 'car',
          targetPool,
          targetCount: parsedCount,
          taxiProbability,
          busProbability,
          emergencyProbability,
        };
        break;
      }
      case 'string': {
        if (stringPool.length === 0) {
          setHasError(true);
          setErrorMessage('String pool cannot be empty');
          return;
        }

        config = {
          type: 'string',
          pool: stringPool,
        };
        break;
      }
      case 'fuzzy':
        config = { type: 'fuzzy' };
        break;
      default:
        return;
    }

    setHasError(false);
    setErrorMessage('');
    onSave(config);
    onClose();
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Configure Randomizer - {place.type.toUpperCase()}</DialogTitle>
      <DialogContent>
        <Box sx={{ pt: 2 }}>
          {/* Integer Configuration */}
          {place.type === 'integer' && (
            <>
              <TextField
                label="Minimum"
                type="text"
                fullWidth
                value={intMin}
                onChange={(e) => {
                  setIntMin(e.target.value);
                  setHasError(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    (e.target as HTMLInputElement).blur();
                  }
                }}
                error={hasError}
                helperText={hasError ? errorMessage : 'Default: 0'}
                sx={{ mb: 2 }}
              />
              <TextField
                label="Maximum"
                type="text"
                fullWidth
                value={intMax}
                onChange={(e) => {
                  setIntMax(e.target.value);
                  setHasError(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    (e.target as HTMLInputElement).blur();
                  }
                }}
                error={hasError}
                helperText={hasError ? errorMessage : 'Default: 10'}
              />
            </>
          )}

          {/* Float Configuration */}
          {place.type === 'float' && (
            <>
              <TextField
                label="Minimum"
                type="text"
                fullWidth
                value={floatMin}
                onChange={(e) => {
                  setFloatMin(e.target.value);
                  setHasError(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    (e.target as HTMLInputElement).blur();
                  }
                }}
                error={hasError}
                helperText={hasError ? errorMessage : 'Default: 0'}
                sx={{ mb: 2 }}
              />
              <TextField
                label="Maximum"
                type="text"
                fullWidth
                value={floatMax}
                onChange={(e) => {
                  setFloatMax(e.target.value);
                  setHasError(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    (e.target as HTMLInputElement).blur();
                  }
                }}
                error={hasError}
                helperText={hasError ? errorMessage : 'Default: 10'}
              />
            </>
          )}

          {/* Boolean Configuration */}
          {place.type === 'boolean' && (
            <Box>
              <Typography gutterBottom>Probability of TRUE</Typography>
              <Slider
                value={trueProbability}
                onChange={(_, value) => setTrueProbability(value as number)}
                min={0}
                max={1}
                step={0.01}
                valueLabelDisplay="on"
                valueLabelFormat={(value) => `${(value * 100).toFixed(0)}%`}
              />
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                Current: {(trueProbability * 100).toFixed(0)}% true, {((1 - trueProbability) * 100).toFixed(0)}% false
              </Typography>
            </Box>
          )}

          {/* Car Configuration */}
          {place.type === 'car' && (
            <Box>
              {/* Target Pool */}
              <Typography variant="subtitle2" gutterBottom>
                Target Pool
              </Typography>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 2, minHeight: '40px' }}>
                {targetPool.map((target, index) => (
                  <Chip
                    key={`${target}-${index}`}
                    label={target}
                    onDelete={() => handleRemoveTarget(index)}
                    size="small"
                  />
                ))}
              </Box>

              {/* Add Target Input */}
              <Box sx={{ display: 'flex', gap: 1, mb: 3 }}>
                <TextField
                  label="Add Target"
                  type="text"
                  fullWidth
                  value={newTarget}
                  onChange={(e) => setNewTarget(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      handleAddTarget();
                    }
                  }}
                  placeholder="e.g., exit_north"
                  size="small"
                />
                <Button variant="outlined" onClick={handleAddTarget} disabled={!newTarget.trim()}>
                  Add
                </Button>
              </Box>

              {/* Target Count */}
              <TextField
                label="Target Count"
                type="text"
                fullWidth
                value={targetCount}
                onChange={(e) => {
                  setTargetCount(e.target.value);
                  setHasError(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    (e.target as HTMLInputElement).blur();
                  }
                }}
                error={hasError}
                helperText={hasError ? errorMessage : 'Number of targets to pick'}
                sx={{ mb: 3 }}
              />

              {/* Taxi Probability */}
              <Typography variant="subtitle2" gutterBottom>Taxi Probability</Typography>
              <Slider
                value={taxiProbability}
                onChange={(_, value) => setTaxiProbability(value as number)}
                min={0}
                max={1}
                step={0.01}
                valueLabelDisplay="on"
                valueLabelFormat={(value) => `${(value * 100).toFixed(0)}%`}
                sx={{ mb: 1 }}
              />
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                {(taxiProbability * 100).toFixed(0)}%
              </Typography>

              {/* Bus Probability */}
              <Typography variant="subtitle2" gutterBottom>Bus Probability</Typography>
              <Slider
                value={busProbability}
                onChange={(_, value) => setBusProbability(value as number)}
                min={0}
                max={1}
                step={0.01}
                valueLabelDisplay="on"
                valueLabelFormat={(value) => `${(value * 100).toFixed(0)}%`}
                sx={{ mb: 1 }}
              />
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                {(busProbability * 100).toFixed(0)}%
              </Typography>

              {/* Emergency Probability */}
              <Typography variant="subtitle2" gutterBottom>Emergency Probability</Typography>
              <Slider
                value={emergencyProbability}
                onChange={(_, value) => setEmergencyProbability(value as number)}
                min={0}
                max={1}
                step={0.01}
                valueLabelDisplay="on"
                valueLabelFormat={(value) => `${(value * 100).toFixed(0)}%`}
                sx={{ mb: 1 }}
              />
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                {(emergencyProbability * 100).toFixed(0)}%
              </Typography>

              {/* Regular Probability (calculated) */}
              <Box sx={{ mt: 2, p: 2, bgcolor: needsNormalization ? '#fff3e0' : '#f5f5f5', borderRadius: 1 }}>
                <Typography variant="subtitle2" gutterBottom>
                  Regular Car Probability: {(regularProbability * 100).toFixed(0)}%
                </Typography>
                {needsNormalization && (
                  <Typography variant="body2" color="warning.main" sx={{ mt: 1 }}>
                    ⚠️ Sum of probabilities exceeds 100% - will be normalized to:
                    Taxi {((taxiProbability / probabilitySum) * 100).toFixed(0)}%,
                    Bus {((busProbability / probabilitySum) * 100).toFixed(0)}%,
                    Emergency {((emergencyProbability / probabilitySum) * 100).toFixed(0)}%
                  </Typography>
                )}
              </Box>
            </Box>
          )}

          {/* String Configuration */}
          {place.type === 'string' && (
            <Box>
              {/* String Pool */}
              <Typography variant="subtitle2" gutterBottom>
                String Pool
              </Typography>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 2, minHeight: '40px' }}>
                {stringPool.map((str, index) => (
                  <Chip
                    key={`${str}-${index}`}
                    label={str}
                    onDelete={() => handleRemoveString(index)}
                    size="small"
                  />
                ))}
              </Box>

              {/* Add String Input */}
              <TextField
                label="Add string to pool"
                type="text"
                fullWidth
                value={newString}
                onChange={(e) => {
                  setNewString(e.target.value);
                  setHasError(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddString();
                  }
                }}
                error={hasError}
                helperText={hasError ? errorMessage : 'Press Enter or click Add to add to pool'}
                sx={{ mb: 2 }}
              />
              <Button
                onClick={handleAddString}
                variant="outlined"
                fullWidth
                sx={{ textTransform: 'none' }}
              >
                Add to Pool
              </Button>
            </Box>
          )}

          {/* Fuzzy - Not Implemented */}
          {place.type === 'fuzzy' && (
            <Typography color="text.secondary">
              Randomization for fuzzy tokens is not yet implemented.
            </Typography>
          )}
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} sx={{ textTransform: 'none' }}>Cancel</Button>
        <Button
          onClick={handleSave}
          variant="contained"
          disabled={place.type === 'fuzzy'}
          sx={{ textTransform: 'none' }}
        >
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default RandomizerConfigDialog;
