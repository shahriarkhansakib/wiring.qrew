export interface HistoryState<T> {
  past: T[];
  present: T;
  future: T[];
  /** What the last step edited; more typing in the same place joins that step. */
  group?: string;
}

export const DEFAULT_HISTORY_LIMIT = 50;

export function createHistory<T>(initial: T): HistoryState<T> {
  return { past: [], present: initial, future: [] };
}

export function pushHistory<T>(
  state: HistoryState<T>,
  next: T,
  limit: number = DEFAULT_HISTORY_LIMIT,
  group?: string,
): HistoryState<T> {
  if (Object.is(state.present, next)) return state;
  if (group !== undefined && group === state.group && state.past.length > 0) {
    return { past: state.past, present: next, future: [], group };
  }
  const nextPast =
    state.past.length >= limit
      ? [...state.past.slice(state.past.length - limit + 1), state.present]
      : [...state.past, state.present];
  return {
    past: nextPast,
    present: next,
    future: [],
    group,
  };
}

export function syncExternalHistory<T>(state: HistoryState<T>, external: T): HistoryState<T> {
  if (Object.is(state.present, external)) return state;
  return {
    past: state.past,
    present: external,
    future: [],
  };
}

/** Swaps the present without adding a step, such as for what the server decides. */
export function replacePresent<T>(state: HistoryState<T>, present: T): HistoryState<T> {
  return Object.is(state.present, present) ? state : { ...state, present };
}

export function canUndo<T>(state: HistoryState<T>): boolean {
  return state.past.length > 0;
}

export function canRedo<T>(state: HistoryState<T>): boolean {
  return state.future.length > 0;
}

export function undoHistory<T>(state: HistoryState<T>): HistoryState<T> {
  if (state.past.length === 0) return state;
  const previous = state.past[state.past.length - 1] as T;
  return {
    past: state.past.slice(0, -1),
    present: previous,
    future: [state.present, ...state.future],
  };
}

export function redoHistory<T>(state: HistoryState<T>): HistoryState<T> {
  if (state.future.length === 0) return state;
  const next = state.future[0] as T;
  return {
    past: [...state.past, state.present],
    present: next,
    future: state.future.slice(1),
  };
}

/** Changes every step, so that neither undo nor redo can bring back what `update` takes out. */
export function rewriteHistory<T>(state: HistoryState<T>, update: (value: T) => T): HistoryState<T> {
  return {
    past: state.past.map(update),
    present: update(state.present),
    future: state.future.map(update),
  };
}
