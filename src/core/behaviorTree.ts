export type Status = 'running' | 'success' | 'failure';

/** A behaviour-tree node. `tick` returns its status; `reset` clears any progress it was holding. */
export interface BtNode<C> {
  tick(ctx: C): Status;
  reset(): void;
}

/** Leaf that runs a function. The function may return 'running' to keep going next tick. */
export function action<C>(
  run: (ctx: C) => Status,
  onReset: () => void = () => undefined,
): BtNode<C> {
  return { tick: run, reset: onReset };
}

/** Leaf that succeeds when the test passes, otherwise fails. Never running. */
export function condition<C>(test: (ctx: C) => boolean): BtNode<C> {
  return { tick: (c) => (test(c) ? 'success' : 'failure'), reset: () => undefined };
}

/**
 * Runs children in order. Keeps its place while a child is running; fails as soon as one fails;
 * succeeds when all have succeeded (and then starts over next time).
 */
export function sequence<C>(...children: BtNode<C>[]): BtNode<C> {
  let at = 0;
  return {
    tick(ctx) {
      while (at < children.length) {
        const status = (children[at] as BtNode<C>).tick(ctx);
        if (status === 'running') return 'running';
        if (status === 'failure') {
          this.reset();
          return 'failure';
        }
        at++;
      }
      at = 0;
      return 'success';
    },
    reset() {
      at = 0;
      children.forEach((c) => c.reset());
    },
  };
}

/**
 * Tries children in priority order every tick (so a higher-priority child can interrupt a lower
 * one). The first child that does not fail decides the result. When the winner changes, the
 * previous winner is reset, so interrupted work does not leave stale state behind.
 */
export function selector<C>(...children: BtNode<C>[]): BtNode<C> {
  let last = -1;
  return {
    tick(ctx) {
      for (let i = 0; i < children.length; i++) {
        const status = (children[i] as BtNode<C>).tick(ctx);
        if (status === 'failure') continue;
        if (last !== i && last >= 0) (children[last] as BtNode<C>).reset();
        last = i;
        return status;
      }
      if (last >= 0) (children[last] as BtNode<C>).reset();
      last = -1;
      return 'failure';
    },
    reset() {
      last = -1;
      children.forEach((c) => c.reset());
    },
  };
}

/**
 * Runs the child only while the test holds, re-checking it every tick (a sequence would not,
 * since it resumes at its running child). When the test stops holding the child is reset.
 */
export function guard<C>(test: (ctx: C) => boolean, child: BtNode<C>): BtNode<C> {
  return {
    tick(ctx) {
      if (!test(ctx)) {
        child.reset();
        return 'failure';
      }
      return child.tick(ctx);
    },
    reset: () => child.reset(),
  };
}

/** Runs a child again and again, forever (always 'running'). A failing child is reset and retried next tick. */
export function repeat<C>(child: BtNode<C>): BtNode<C> {
  return {
    tick(ctx) {
      const status = child.tick(ctx);
      if (status === 'failure') child.reset();
      return 'running';
    },
    reset: () => child.reset(),
  };
}

/** Picks the child by key each tick, e.g. by activity. Switching key resets the old child. */
export function branch<C>(
  key: (ctx: C) => string,
  children: Readonly<Record<string, BtNode<C>>>,
  fallback: BtNode<C>,
): BtNode<C> {
  let current = '';
  return {
    tick(ctx) {
      const k = key(ctx);
      if (k !== current) {
        (children[current] ?? fallback).reset();
        current = k;
      }
      return (children[k] ?? fallback).tick(ctx);
    },
    reset() {
      current = '';
      Object.values(children).forEach((c) => c.reset());
      fallback.reset();
    },
  };
}
