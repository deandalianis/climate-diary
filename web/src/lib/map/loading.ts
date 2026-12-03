// Runs something that loads, so that no loading state can last (review F17;
// docs/design/map-controls.md, "Loading and errors"): it ends in the result or in a
// failure with a way to try again, by a deadline at the latest. Free of the DOM.

/** How long an attempt may take before it counts as failed. */
export const ATTEMPT_TIMEOUT_MS = 45_000;

/** What shows an attempt to the visitor. */
export interface LoadingView {
  loading(): void;
  done(): void;
  failed(error: unknown, retry: () => void): void;
}

/** `task`'s outcome, or a failure after `ms`. */
export function withTimeout<T>(task: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`No answer after ${ms} ms`)), ms);
    task.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

/**
 * A runner of attempts on one view. Only the latest attempt reaches the view and applies
 * its result; one that was overtaken, or that finishes after its deadline, is dropped.
 */
export function attempts(view: LoadingView, timeoutMs = ATTEMPT_TIMEOUT_MS) {
  let latest = 0;
  const run = async <T>(task: () => Promise<T>, apply: (result: T) => void): Promise<void> => {
    const ticket = ++latest;
    view.loading();
    try {
      const result = await withTimeout(task(), timeoutMs);
      if (ticket !== latest) return;
      apply(result);
      view.done();
    } catch (error) {
      if (ticket === latest) view.failed(error, () => void run(task, apply));
    }
  };
  return run;
}
