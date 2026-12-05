import type { VisualCommit, VisualRef, VisualState } from './types';

/** A state after inheritance has been applied. */
export interface ResolvedVisualState {
  commits: VisualCommit[];
  branches: VisualRef[];
  tags: VisualRef[];
  head?: string;
}

/**
 * Resolves `extends` chains. A child appends commits and replaces a branch,
 * tag, or head list only when it declares one. Cycles are ignored after the
 * first repeat; validation reports them before the renderer sees them.
 */
export function resolveVisualStates(states: VisualState[]): Map<string, ResolvedVisualState> {
  const byId = new Map<string, VisualState>();
  for (const state of states) {
    if (!byId.has(state.id)) {
      byId.set(state.id, state);
    }
  }

  const resolved = new Map<string, ResolvedVisualState>();

  const resolve = (id: string, visiting: Set<string>): ResolvedVisualState => {
    const cached = resolved.get(id);
    if (cached) {
      return cached;
    }

    const state = byId.get(id);
    if (!state) {
      return { commits: [], branches: [], tags: [] };
    }

    if (visiting.has(id)) {
      return {
        commits: state.commits ?? [],
        branches: state.branches ?? [],
        tags: state.tags ?? [],
        head: state.head,
      };
    }

    visiting.add(id);
    const parent = state.extends ? resolve(state.extends, visiting) : undefined;
    visiting.delete(id);

    const result: ResolvedVisualState = {
      commits: [...(parent?.commits ?? []), ...(state.commits ?? [])],
      branches: state.branches ?? parent?.branches ?? [],
      tags: state.tags ?? parent?.tags ?? [],
      head: state.head ?? parent?.head,
    };

    resolved.set(id, result);
    return result;
  };

  for (const state of byId.values()) {
    resolve(state.id, new Set());
  }

  return resolved;
}
