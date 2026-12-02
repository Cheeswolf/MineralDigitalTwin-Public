export {};

declare global {
  interface Window {
    __mdtCamera?: () => { position: [number, number, number]; target: [number, number, number] };
    __mdtHome?: { position: [number, number, number]; target: [number, number, number] };
    __mdtProject?: (id: string) => { x: number; y: number } | null;
    __mdtProjectBox?: (id: string) => { points: { x: number; y: number }[]; width: number; height: number } | null;
    __mdtObjectBox?: (id: string) => {
      min: [number, number, number];
      max: [number, number, number];
      size: [number, number, number];
      center: [number, number, number];
    } | null;
    __mdtAdvance?: (ticks: number) => void;
    __mdtState?: () => {
      tick: number;
      simSeconds: number;
      history: number;
      firstTick: number | null;
      firstSeconds: number | null;
      lastTick: number | null;
      lastSeconds: number | null;
      alerts: number;
      selected: string | null;
      view: '3d' | 'diagram';
      paused: boolean;
    };
    __mdtStats?: () => {
      samples: number;
      fps: number;
      frameP50: number;
      frameP95: number;
      calls: number;
      triangles: number;
      dpr: number;
      renderer: string;
    };
    __mdtTopologyAudit?: () => {
      id: string;
      fromErrorM: number;
      toErrorM: number;
      gravityOk: boolean | null;
      curveGravityOk: boolean | null;
      maxUpwardStepM: number | null;
      netDropM: number | null;
      minY: number;
      maxY: number;
    }[];
    __mdtSceneReady?: boolean;
  }
}
