import type { DeviceId, StreamKind } from './types.ts';

/** Canonical process topology, independent of the 3D geometry. */
export interface ProcessEdgeDef {
  id: string;
  from: string;
  to: string;
  stream: StreamKind;
  label: string;
}

export const OUTLET_ID = 'OUTLET';

export const PROCESS_EDGES: ProcessEdgeDef[] = [
  { id: 'bin-fd', from: 'BN-01.out', to: 'FD-01.in', stream: 'feed', label: '新给矿' },
  { id: 'fd-bm', from: 'FD-01.out', to: 'BM-01.feed', stream: 'feed', label: '新给矿' },
  { id: 'water-mill', from: 'WATER.mill', to: 'BM-01.water', stream: 'water', label: '磨机补水' },
  { id: 'mill-su', from: 'BM-01.discharge', to: 'SU-01.in', stream: 'slurry', label: '磨机排矿' },
  { id: 'water-sump', from: 'WATER.sump', to: 'SU-01.water', stream: 'water', label: '池补水' },
  { id: 'su-pu', from: 'SU-01.out', to: 'PU-01.suction', stream: 'slurry', label: '泵送矿浆' },
  { id: 'pu-cy', from: 'PU-01.discharge', to: 'CY-01.feed', stream: 'slurry', label: '旋流器给料' },
  { id: 'cy-bm', from: 'CY-01.underflow', to: 'BM-01.return', stream: 'return', label: '底流返砂' },
  { id: 'cy-out', from: 'CY-01.overflow', to: OUTLET_ID, stream: 'overflow', label: '溢流产出' },
];

export const DEVICE_IDS: DeviceId[] = ['BN-01', 'FD-01', 'BM-01', 'SU-01', 'PU-01', 'CY-01'];
