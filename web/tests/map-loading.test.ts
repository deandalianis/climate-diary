// Review F17: a spinner that never stopped after an error.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { attempts, type LoadingView } from "../src/lib/map/loading";

function view() {
  const shown: string[] = [];
  let retry: (() => void) | null = null;
  const target: LoadingView = {
    loading: () => shown.push("loading"),
    done: () => shown.push("done"),
    failed: (_, again) => {
      shown.push("failed");
      retry = again;
    },
  };
  return { target, shown, retry: () => retry?.() };
}

const settle = () => vi.advanceTimersByTimeAsync(0);

describe("attempts", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("ends a failed load in a message with a way to try again", async () => {
    const { target, shown, retry } = view();
    const task = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue("data");
    const apply = vi.fn();
    void attempts(target)(task, apply);
    await settle();
    expect(shown).toEqual(["loading", "failed"]);
    expect(apply).not.toHaveBeenCalled();

    retry();
    await settle();
    expect(shown).toEqual(["loading", "failed", "loading", "done"]);
    expect(apply).toHaveBeenCalledWith("data");
  });

  it("does not wait for ever for a load that never ends", async () => {
    const { target, shown } = view();
    void attempts(target, 1000)(() => new Promise<never>(() => {}), vi.fn());
    await vi.advanceTimersByTimeAsync(999);
    expect(shown).toEqual(["loading"]);
    await vi.advanceTimersByTimeAsync(1);
    expect(shown).toEqual(["loading", "failed"]);
  });

  it("drops a result that arrives after its deadline", async () => {
    const { target, shown } = view();
    const apply = vi.fn();
    const late = new Promise((resolve) => setTimeout(resolve, 2000));
    void attempts(target, 1000)(() => late, apply);
    await vi.advanceTimersByTimeAsync(3000);
    expect(shown).toEqual(["loading", "failed"]);
    expect(apply).not.toHaveBeenCalled();
  });

  it("lets only the latest attempt reach the page", async () => {
    const { target, shown } = view();
    const run = attempts(target);
    let fail: (error: Error) => void = () => {};
    void run(() => new Promise<never>((_, reject) => (fail = reject)), vi.fn());
    void run(() => Promise.resolve(), vi.fn());
    await settle();
    fail(new Error("overtaken"));
    await settle();
    expect(shown).toEqual(["loading", "loading", "done"]);
  });
});
