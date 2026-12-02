/** Shared domain types for the grinding-circuit digital twin. */

export type DeviceId = 'BN-01' | 'FD-01' | 'BM-01' | 'SU-01' | 'PU-01' | 'CY-01';
export type DeviceStatus = 'running' | 'warning' | 'error' | 'offline';
export type DemoEvent = 'pump-flow-drop' | 'bearing-heat' | 'classification-fault';
export type AlertSeverity = 'info' | 'warning' | 'error';
export type StreamKind = 'feed' | 'slurry' | 'return' | 'overflow' | 'water';

export interface Inputs {
  /** New dry solids fed to the circuit, t/h. */
  feedDryTph: number;
  /** Make-up water to the mill inlet, t/h. */
  millWaterTph: number;
  /** Make-up water to the sump, t/h. */
  sumpWaterTph: number;
}

export interface Alert {
  id: string;
  /** Simulation clock, seconds. */
  ts: number;
  deviceId: DeviceId;
  severity: AlertSeverity;
  message: string;
}

export interface Totals {
  ticks: number;
  /** Cumulative external solids in (feed), t. */
  solidsInT: number;
  /** Cumulative external water in (mill + sump make-up), t. */
  waterInT: number;
  /** Cumulative solids leaving via cyclone overflow, t. */
  overflowSolidsT: number;
  overflowWaterT: number;
  /** Cumulative solids/water leaving via the explicit sump overflow, t. */
  sumpOverflowSolidsT: number;
  sumpOverflowWaterT: number;
  energyKwh: number;
}

export interface EdgeFlow {
  id: string;
  from: string;
  to: string;
  stream: StreamKind;
  solidsTph: number;
  waterTph: number;
  m3h: number;
}

export interface DeviceSnapshot {
  BN: { levelPct: number | null; modeled: false };
  FD: { feedDryTph: number };
  BM: {
    powerKw: number;
    speedRpm: number;
    speedIsSetting: true;
    bearingTempC: number;
    vibrationMmS: number;
    solidsT: number;
    waterT: number;
    dischargeSolidsTph: number;
    dischargeWaterTph: number;
  };
  SU: {
    solidsT: number;
    waterT: number;
    volumeM3: number;
    levelPct: number;
    solidsMassPct: number;
    capacityM3: number;
  };
  PU: {
    flowM3h: number;
    pressureKpa: number;
    powerKw: number;
    running: boolean;
  };
  CY: {
    feedSolidsTph: number;
    feedWaterTph: number;
    feedM3h: number;
    feedPressureKpa: number;
    underflowSolidsTph: number;
    underflowWaterTph: number;
    overflowSolidsTph: number;
    overflowWaterTph: number;
    overflowSolidsMassPct: number;
    p80Um: number;
    solidsReturnPct: number;
  };
}

export interface Kpi {
  feedDryTph: number;
  overflowDryTph: number;
  millPowerKw: number;
  p80Um: number;
  circulatingLoadPct: number | null;
  levelPct: number;
  specificEnergyKwhPerT: number | null;
}

export interface Snapshot {
  tick: number;
  simSeconds: number;
  inputs: Inputs;
  status: { overall: DeviceStatus; byId: Record<DeviceId, DeviceStatus> };
  devices: DeviceSnapshot;
  edges: EdgeFlow[];
  kpi: Kpi;
  alerts: Alert[];
  activeEvents: { event: DemoEvent; remainingSec: number }[];
  totals: Totals;
}
