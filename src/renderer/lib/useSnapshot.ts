import { useEffect, useState } from 'react';
import type { AppSnapshot } from '../../shared/types';
import { api } from './api';

export function useSnapshot(): AppSnapshot | null {
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null);

  useEffect(() => {
    let alive = true;
    let received = false;

    const unsubscribe = api.onSnapshot((next) => {
      received = true;
      if (alive) {
        setSnapshot(next);
      }
    });

    void api
      .getSnapshot()
      .then((next) => {
        if (alive && !received) {
          setSnapshot(next);
        }
      })
      .catch(() => {
        // The loading screen keeps the app from flashing incomplete state.
      });

    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);

  return snapshot;
}
