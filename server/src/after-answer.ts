export type AfterAnswer = ReturnType<typeof afterAnswer>;

/**
 * The work a request starts and does not wait for. It is kept until it ends, so that a server told
 * to stop can wait for it. A failure is logged.
 */
export function afterAnswer(log_error: (error: unknown) => void) {
  const unfinished = new Set<Promise<void>>();
  return {
    run(work: Promise<void>): void {
      const kept: Promise<void> = work.catch(log_error).finally(() => unfinished.delete(kept));
      unfinished.add(kept);
    },
    /** Resolves once the work under way now has ended. */
    async finished(): Promise<void> {
      await Promise.all(unfinished);
    },
    unfinished_count: () => unfinished.size,
  };
}
