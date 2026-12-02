import { create } from 'zustand';
import { MineralSimulator, type DemoEvent, type DeviceId, type Snapshot } from '@mdt/sim';

export const HISTORY_LIMIT = 900;

const simulator = new MineralSimulator();

export interface AppState {
  snapshot: Snapshot;
  /** Bounded history: the most recent 900 one-second snapshots (15 min). */
  history: Snapshot[];
  selectedId: DeviceId | null;
  view: '3d' | 'diagram';
  paused: boolean;
  showFlows: boolean;
  infoOpen: boolean;
  tick: () => void;
  /** Advances the same business step synchronously; test hook for long-run history checks. */
  advance: (ticks: number) => void;
  select: (id: DeviceId | null) => void;
  setView: (view: '3d' | 'diagram') => void;
  togglePaused: () => void;
  setPaused: (paused: boolean) => void;
  inject: (event: DemoEvent) => void;
  clearEvents: () => void;
  reset: () => void;
  toggleFlows: () => void;
  setInfoOpen: (open: boolean) => void;
}

export const useAppStore = create<AppState>((set, get) => ({
  snapshot: simulator.snapshot(),
  history: [simulator.snapshot()],
  selectedId: null,
  view: '3d',
  paused: false,
  showFlows: true,
  infoOpen: false,

  tick: () => {
    if (get().paused) return;
    const snapshot = simulator.step(1);
    set((state) => ({
      snapshot,
      history: [...state.history, snapshot].slice(-HISTORY_LIMIT),
    }));
  },

  advance: (ticks) => {
    let snapshot = get().snapshot;
    const nextHistory: Snapshot[] = [...get().history];
    for (let i = 0; i < Math.max(0, Math.floor(ticks)); i++) {
      snapshot = simulator.step(1);
      nextHistory.push(snapshot);
    }
    set({ snapshot, history: nextHistory.slice(-HISTORY_LIMIT) });
  },

  select: (id) =>
    set((state) => ({
      selectedId: id,
      infoOpen: id === null ? state.infoOpen : false,
    })),

  setView: (view) => set({ view }),
  togglePaused: () => set((state) => ({ paused: !state.paused })),
  setPaused: (paused) => set({ paused }),

  inject: (event) => {
    simulator.inject(event);
    set({ snapshot: simulator.snapshot() });
  },
  clearEvents: () => {
    simulator.clearEvents();
    set({ snapshot: simulator.snapshot() });
  },
  reset: () => {
    simulator.reset();
    const snapshot = simulator.snapshot();
    set({ snapshot, history: [snapshot], paused: false, selectedId: null });
  },
  toggleFlows: () => set((state) => ({ showFlows: !state.showFlows })),
  setInfoOpen: (open) => set({ infoOpen: open }),
}));

/** Read-only access for tests and the simulation clock. */
export function simulationNow(): Snapshot {
  return useAppStore.getState().snapshot;
}
