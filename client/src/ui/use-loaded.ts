import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { useServices } from '@/services';
import { problemWords } from './use-send';

/** How soon a screen shows what another caregiver did. */
const REFRESH_PERIOD_MS = 30_000;

interface Loading<Loaded> {
  load: () => Promise<Loaded>;
  loaded?: Loaded;
  problem?: string;
}

/**
 * What `load` gives, read again while the screen is looked at. A read that fails leaves the last
 * one in place, beside the words for what went wrong. Memoise `load`: a new one starts afresh.
 */
export function useLoaded<Loaded>(load: () => Promise<Loaded>) {
  const { device } = useServices();
  const [loading, setLoading] = useState<Loading<Loaded>>({ load });
  const reads_started = useRef(0);

  const reload = useCallback(async () => {
    reads_started.current += 1;
    const read_number = reads_started.current;
    let outcome: Pick<Loading<Loaded>, 'loaded' | 'problem'>;
    try {
      outcome = { loaded: await load() };
    } catch (error) {
      outcome = { problem: problemWords(error) };
    }
    // A slow read must not undo what a later one showed.
    if (read_number !== reads_started.current) return;
    setLoading((last) => ({
      ...(last.load === load ? last : { load }),
      problem: undefined,
      ...outcome,
    }));
  }, [load]);

  // Not `useFocusEffect`, which does not run for a screen that a guard has just brought back.
  const is_focused = useIsFocused();
  useEffect(() => {
    if (!is_focused) return;
    void reload();
    const reloadIfActive = () => {
      if (AppState.currentState === 'active') void reload();
    };
    const stopRefreshing = device.every(REFRESH_PERIOD_MS, reloadIfActive);
    const listening = AppState.addEventListener('change', reloadIfActive);
    return () => {
      stopRefreshing();
      listening.remove();
    };
  }, [device, is_focused, reload]);

  const { loaded, problem } =
    loading.load === load ? loading : { loaded: undefined, problem: undefined };
  return { loaded, problem, reload };
}
