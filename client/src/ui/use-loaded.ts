import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { useServices } from '@/services';
import { problemWords } from './use-send';

/** How soon a screen shows what another caregiver did. */
const REFRESH_PERIOD_MS = 30_000;

interface Loading<Loaded> {
  load: () => Promise<Loaded>;
  /** The household's generation when it was read. */
  generation: number;
  loaded?: Loaded;
  problem?: string;
}

/**
 * What `load` gives, read again while the screen is looked at. A read that fails leaves the last
 * one in place, beside the words for what went wrong. Memoise `load`: a new one starts afresh, and
 * so does a change of household, even on a screen that is not looked at.
 */
export function useLoaded<Loaded>(load: () => Promise<Loaded>) {
  const { device, shown_household } = useServices();
  const { subscribe, getGeneration } = shown_household;
  const generation = useSyncExternalStore(subscribe, getGeneration, getGeneration);
  const [loading, setLoading] = useState<Loading<Loaded>>({ load, generation });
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
    // Nor may one that was asked of the household before this one be shown.
    if (generation !== getGeneration()) return;
    setLoading((last) => ({
      ...(last.load === load && last.generation === generation ? last : { load, generation }),
      problem: undefined,
      ...outcome,
    }));
  }, [load, generation, getGeneration]);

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

  const is_current = loading.load === load && loading.generation === generation;
  const { loaded, problem } = is_current ? loading : { loaded: undefined, problem: undefined };
  return { loaded, problem, reload };
}
