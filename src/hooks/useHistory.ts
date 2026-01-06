import { useState, useCallback } from 'react';

export function useHistory<T>(initialState: T, maxHistory = 50) {
  const [past, setPast] = useState<T[]>([]);
  const [present, setPresent] = useState<T>(initialState);
  const [future, setFuture] = useState<T[]>([]);

  const setState = useCallback((newState: T) => {
    // Detect duplicate snapshots
    const stateChanged = JSON.stringify(present) !== JSON.stringify(newState);

    if (!stateChanged) {
      console.warn('[History] ⚠️ Identical snapshot - no actual change!');
    }
    setPast(prev => [...prev.slice(-maxHistory + 1), present]);
    setPresent(newState);
    setFuture([]);
  }, [present, maxHistory, past.length]);

  const undo = useCallback(() => {
    if (past.length === 0) {
      return;
    }

    const previous = past[past.length - 1];
    setPast(prev => prev.slice(0, -1));
    setFuture(prev => [present, ...prev]);
    setPresent(previous);
  }, [past, present]);

  const redo = useCallback(() => {
    if (future.length === 0) {
      return;
    }

    const next = future[0];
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
