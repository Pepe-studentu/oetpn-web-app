import React from 'react';
import { Typography } from '@mui/material';
import { attachUI } from '../types';
import type { ValueEditorProps } from '../types';
import { renderPrimitiveInPlace } from '../_renderShared';

const ValueEditor: React.FC<ValueEditorProps<unknown>> = () => (
  <div className="fuzzy-placeholder">Fuzzy editing not implemented</div>
);

attachUI<unknown, never>('fuzzy', {
  renderInPlace: renderPrimitiveInPlace,
  renderInList: () => <Typography variant="caption">Fuzzy token</Typography>,
  ValueEditor,
});
