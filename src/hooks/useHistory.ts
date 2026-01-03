import { useState, useCallback } from 'react';

export function useHistory<T>(initialState: T, maxHistory = 50) {
  const [past, setPast] = useState<T[]>([]);
  const [present, setPresent] = useState<T>(initialState);
  const [future, setFuture] = useState<T[]>([]);

  const setState = useCallback((newState: T) => {
    // Detect duplicate snapshots
    const stateChanged = JSON.stringify(present) !== JSON.stringify(newState);

    console.log('[History] setState called');
    if (!stateChanged) {
      console.warn('[History] ⚠️ Identical snapshot - no actual change!');
    }
    console.log('[History] Past buffer length:', past.length);

    setPast(prev => [...prev.slice(-maxHistory + 1), present]);
    setPresent(newState);
    setFuture([]);
  }, [present, maxHistory, past.length]);

  const undo = useCallback(() => {
    if (past.length === 0) {
      console.log('[History] Undo blocked - no past states');
      return;
    }

    const previous = past[past.length - 1];
    console.log('[History] 🔙 UNDO');
    console.log('[History] Restoring state from past buffer');
    console.log('[History] Past remaining:', past.length - 1);

    setPast(prev => prev.slice(0, -1));
    setFuture(prev => [present, ...prev]);
    setPresent(previous);
  }, [past, present]);

  const redo = useCallback(() => {
    if (future.length === 0) {
      console.log('[History] Redo blocked - no future states');
      return;
    }

    const next = future[0];
    console.log('[History] 🔜 REDO');
    console.log('[History] Restoring state from future buffer');
    console.log('[History] Future remaining:', future.length - 1);

    setPast(prev => [...prev, present]);
    setFuture(prev => prev.slice(1));
    setPresent(next);
  }, [future, present]);

  const clearHistory = useCallback(() => {
    setPast([]);
    setFuture([]);
  }, []);

  return {
    state: present,
    setState,
    undo,
    redo,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    clearHistory,
  };
}
