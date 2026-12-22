import { useRef, useState } from 'react';

import { ApiError } from '@/api';

/** Its words are for the caregiver, such as what is missing from a form. */
export class ShownError extends Error {}

/** Runs one step at a time, and keeps the words for what went wrong with the last. */
export function useSend() {
  const [is_sending, setIsSending] = useState(false);
  const [problem, setProblem] = useState<string>();
  const is_running = useRef(false);

  async function send(step: () => Promise<void>): Promise<void> {
    if (is_running.current) return;
    is_running.current = true;
    setProblem(undefined);
    setIsSending(true);
    try {
      await step();
    } catch (error) {
      setProblem(problemWords(error));
    } finally {
      is_running.current = false;
      setIsSending(false);
    }
  }

  const forgetProblem = () => setProblem(undefined);
  return { is_sending, problem, send, forgetProblem };
}

export function problemWords(error: unknown): string {
  const is_for_the_caregiver = error instanceof ApiError || error instanceof ShownError;
  return is_for_the_caregiver ? error.message : 'Something went wrong. Try again.';
}
