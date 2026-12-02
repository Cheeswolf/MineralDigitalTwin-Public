import type { DeviceId, StreamKind } from '@mdt/sim';

export type PortName =
  | 'in'
  | 'out'
  | 'feed'
  | 'return'
  | 'discharge'
  | 'water'
  | 'suction'
  | 'underflow'
  | 'overflow';

export interface DeviceEntry {
  id: DeviceId;
  name: string;
  kind: 'bin' | 'feeder' | 'mill' | 'sump' | 'pump' | 'cyclone';
  model:
    | { type: 'glb'; file: string; scale: number; rotationY: number }
    | { type: 'procedural'; component: 'hopper' | 'sump' | 'pump' | 'mill' };
  /** Group position in metres. */
  position: [number, number, number];
  /** Group Y rotation (procedural or model alignment inside the group). */
  rotationY: number;
  /** Ports in group-local metres (after the group rotation). */
  ports: Partial<Record<PortName, [number, number, number]>>;
  camera: { offset: [number, number, number]; targetY: number };
  labelOffset: [number, number, number];
  modeledNote: string;
}

export const DEVICES: Record<DeviceId, DeviceEntry> = {
  'BN-01': {
    id: 'BN-01',
    name: '给料仓',
    kind: 'bin',
    model: { type: 'procedural', component: 'hopper' },
    position: [5, 0, 15],
    rotationY: 0,
    ports: { out: [0, 6.0, 0] },
    camera: { offset: [7, 8, 11], targetY: 4 },
    labelOffset: [-3, 9.4, 0],
    modeledNote: '料位为示意，不参与库存/质量守恒；上游破碎产品边界。',
  },
  'FD-01': {
    id: 'FD-01',
    name: '板式给料机',
    kind: 'feeder',
    model: { type: 'glb', file: 'apron-feeder-13382.glb', scale: 7.5 / 10.19, rotationY: Math.PI / 2 },
    position: [11, 1.5, 15],
    rotationY: 0,
    ports: { in: [-3.7, 4.3, 0], out: [3.7, 1.3, 0] },
    camera: { offset: [6, 7, 10], targetY: 2.5 },
    labelOffset: [2, 5.0, -3.4],
    modeledNote: '新给矿 60 t/h 干固体；给料量来自模拟器输入；设备布置在 1.5 m 混凝土基础上。',
  },
  'BM-01': {
    id: 'BM-01',
    name: '溢流型球磨机',
    kind: 'mill',
    model: { type: 'procedural', component: 'mill' },
    position: [22, 0, 15],
    rotationY: 0,
    ports: {
      feed: [-4.9, 2.6, 0.9],
      return: [-4.9, 2.75, -0.8],
      water: [-4.9, 2.3, 1.6],
      discharge: [4.9, 2.2, 0],
    },
    camera: { offset: [11, 8, 15], targetY: 2.8 },
    labelOffset: [0, 6.4, 0],
    modeledNote:
      '自制单机模型：筒体、端盖、轴承、齿圈护罩、电机与排矿筛已分离，替换含集成平台/泵池的 GLB；转速 16 rpm 为设定值，功率/温振/P80 为演示代理。',
  },
  'SU-01': {
    id: 'SU-01',
    name: '矿浆池',
    kind: 'sump',
    model: { type: 'procedural', component: 'sump' },
    position: [32, 0, 15],
    rotationY: 0,
    ports: { in: [0, 1.9, -1.8], water: [0, 1.9, 1.8], out: [2.5, 0.8, 0] },
    camera: { offset: [7, 6, 10], targetY: 1.5 },
    labelOffset: [0, 4.4, 2.2],
    modeledNote: '液位由固体/水库存与 115 m³ 假设容量计算；槽体视觉比例非真实设计。',
  },
  'PU-01': {
    id: 'PU-01',
    name: '渣浆泵',
    kind: 'pump',
    model: { type: 'procedural', component: 'pump' },
    position: [34, 0, 7],
    rotationY: 0,
    ports: { suction: [-1.6, 0.9, 0], discharge: [1.5, 1.5, 0] },
    camera: { offset: [10, 7, 4], targetY: 1.2 },
    labelOffset: [0, 2.8, -2.6],
    modeledNote: '流量/压力为旋流器入口估算代理；泵振动等无依据指标已删除。',
  },
  'CY-01': {
    id: 'CY-01',
    name: '水力旋流器组',
    kind: 'cyclone',
    model: { type: 'glb', file: 'hydrocyclone-13403.glb', scale: 6.0 / 6.39, rotationY: 0 },
    position: [41, 3.6, 18],
    rotationY: 0,
    ports: {
      feed: [-2.6, 6.0, 0.6],
      underflow: [0, 0.4, 0],
      overflow: [2.6, 6.2, -0.6],
    },
    camera: { offset: [7, 9, 11], targetY: 5.5 },
    labelOffset: [0, 9.6, 0],
    modeledNote: '置于 3.6 m 平台，底流高于磨机返砂口，返砂管线全程下降。',
  },
};

export const OUTLET = {
  id: 'OUTLET',
  name: '溢流 → 下游（未建模）',
  position: [49, 0, 18] as [number, number, number],
  port: [0, 4.8, 0] as [number, number, number],
};

/** External process-water boundary headers (not devices, not self-loops). */
export const WATER_HEADERS = {
  mill: {
    id: 'WATER.mill',
    name: '工艺水（磨机）',
    position: [16, 0, 10] as [number, number, number],
    port: [0, 2.4, 0] as [number, number, number],
  },
  sump: {
    id: 'WATER.sump',
    name: '工艺水（矿浆池）',
    position: [28, 0, 10] as [number, number, number],
    port: [0, 1.9, 0] as [number, number, number],
  },
} as const;

export interface EdgeDef {
  id: string;
  from: { device: DeviceId; port: PortName };
  to: { device: DeviceId | 'OUTLET'; port: PortName };
  stream: StreamKind;
  label: string;
  /** Intermediate world points; the first/last are the actual port positions. */
  waypoints: [number, number, number][];
  /** Water edges start at an external boundary header rather than a device port. */
  fromWorld?: [number, number, number];
  gravity?: boolean;
}

export const EDGES: EdgeDef[] = [
  {
    id: 'bin-fd',
    from: { device: 'BN-01', port: 'out' },
    to: { device: 'FD-01', port: 'in' },
    stream: 'feed',
    label: '新给矿',
    gravity: true,
    waypoints: [
      [5, 6.0, 15],
      [6.2, 5.9, 15],
      [7.3, 5.8, 15],
    ],
  },
  {
    id: 'fd-bm',
    from: { device: 'FD-01', port: 'out' },
    to: { device: 'BM-01', port: 'feed' },
    stream: 'feed',
    label: '新给矿',
    gravity: true,
    waypoints: [
      [14.7, 2.8, 15],
      [15.6, 2.7, 15.4],
      [17.1, 2.6, 15.9],
    ],
  },
  {
    id: 'water-mill',
    from: { device: 'BM-01', port: 'water' },
    to: { device: 'BM-01', port: 'water' },
    fromWorld: [16, 2.4, 10],
    stream: 'water',
    label: '磨机补水',
    waypoints: [
      [16, 2.4, 10],
      [16.6, 2.4, 12.6],
      [17.1, 2.3, 16.6],
    ],
  },
  {
    id: 'mill-su',
    from: { device: 'BM-01', port: 'discharge' },
    to: { device: 'SU-01', port: 'in' },
    stream: 'slurry',
    label: '磨机排矿',
    gravity: true,
    waypoints: [
      [26.9, 2.2, 15],
      [29.2, 2.05, 14.2],
      [32, 1.9, 13.2],
    ],
  },
  {
    id: 'water-sump',
    from: { device: 'SU-01', port: 'water' },
    to: { device: 'SU-01', port: 'water' },
    fromWorld: [28, 1.9, 10],
    stream: 'water',
    label: '池补水',
    waypoints: [
      [28, 1.9, 10],
      [28.6, 1.9, 12.2],
      [30.4, 1.9, 16.2],
      [32, 1.9, 16.8],
    ],
  },
  {
    id: 'su-pu',
    from: { device: 'SU-01', port: 'out' },
    to: { device: 'PU-01', port: 'suction' },
    stream: 'slurry',
    label: '泵送矿浆',
    waypoints: [
      [34.5, 0.8, 15],
      [35.0, 0.8, 11],
      [32.4, 0.9, 7],
    ],
  },
  {
    id: 'pu-cy',
    from: { device: 'PU-01', port: 'discharge' },
    to: { device: 'CY-01', port: 'feed' },
    stream: 'slurry',
    label: '旋流器给料',
    waypoints: [
      [35.5, 1.5, 7],
      [37.5, 3.2, 8],
      [38.8, 8.0, 17.2],
      [38.4, 9.6, 18.6],
    ],
  },
  {
    id: 'cy-bm',
    from: { device: 'CY-01', port: 'underflow' },
    to: { device: 'BM-01', port: 'return' },
    stream: 'return',
    label: '底流返砂',
    gravity: true,
    waypoints: [
      [41, 4.0, 18],
      [41, 3.4, 20.2],
      [24, 3.0, 20.2],
      [22, 2.8, 16.6],
      [17.1, 2.75, 14.2],
    ],
  },
  {
    id: 'cy-out',
    from: { device: 'CY-01', port: 'overflow' },
    to: { device: 'OUTLET', port: 'out' },
    stream: 'overflow',
    label: '溢流产出',
    gravity: true,
    waypoints: [
      [43.6, 9.8, 17.4],
      [46.0, 8.2, 17.6],
      [49, 4.8, 18],
    ],
  },
];

export function rotateLocalY(local: [number, number, number], rotationY: number): [number, number, number] {
  const [x, y, z] = local;
  const c = Math.cos(rotationY);
  const s = Math.sin(rotationY);
  return [x * c + z * s, y, -x * s + z * c];
}

export function portWorld(deviceId: DeviceId, port: PortName): [number, number, number] {
  const entry = DEVICES[deviceId];
  const local = entry.ports[port];
  if (!local) throw new Error(`Unknown port ${deviceId}.${port}`);
  const rotated = rotateLocalY(local, entry.rotationY);
  return [entry.position[0] + rotated[0], entry.position[1] + rotated[1], entry.position[2] + rotated[2]];
}

/** Camera fallback; the live home pose is fitted to the actual scene bounds at runtime. */
export const CAMERA_HOME = {
  position: [26, 30, 56] as [number, number, number],
  target: [26, 3, 15] as [number, number, number],
};

export function cameraFor(deviceId: DeviceId): { position: [number, number, number]; target: [number, number, number] } {
  const d = DEVICES[deviceId];
  const [ox, oy, oz] = d.camera.offset;
  return {
    position: [d.position[0] + ox, d.position[1] + oy, d.position[2] + oz],
    target: [d.position[0], d.position[1] + d.camera.targetY, d.position[2]],
  };
}
