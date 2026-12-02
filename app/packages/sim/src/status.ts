import type { DeviceId, DeviceStatus, Snapshot } from './types.ts';
import type { SimConfig, ThresholdBand } from './config.ts';

export const DEVICE_NAMES: Record<DeviceId, string> = {
  'BN-01': '给料仓',
  'FD-01': '板式给料机',
  'BM-01': '溢流型球磨机',
  'SU-01': '矿浆池',
  'PU-01': '渣浆泵',
  'CY-01': '水力旋流器组',
};

export const DEVICE_ORDER: DeviceId[] = ['BN-01', 'FD-01', 'BM-01', 'SU-01', 'PU-01', 'CY-01'];

export interface MetricRule {
  key: string;
  device: DeviceId;
  label: string;
  unit: string;
  direction: 'high' | 'low';
  band: ThresholdBand;
  value: (devices: Snapshot['devices']) => number;
}

const band = (b: ThresholdBand): ThresholdBand => ({ ...b });

/** Rules are the single source for device status. Hysteresis uses the current level. */
export function createMetricRules(config: SimConfig): MetricRule[] {
  const t = config.thresholds;
  return [
    {
      key: 'bm-temp',
      device: 'BM-01',
      label: '轴承温度',
      unit: '°C',
      direction: 'high',
      band: band(t.bmTemp),
      value: (d) => d.BM.bearingTempC,
    },
    {
      key: 'bm-vibration',
      device: 'BM-01',
      label: '振动速度',
      unit: 'mm/s',
      direction: 'high',
      band: band(t.bmVibration),
      value: (d) => d.BM.vibrationMmS,
    },
    {
      key: 'su-level-high',
      device: 'SU-01',
      label: '矿浆池液位',
      unit: '%',
      direction: 'high',
      band: band(t.suLevelHigh),
      value: (d) => d.SU.levelPct,
    },
    {
      key: 'su-level-low',
      device: 'SU-01',
      label: '矿浆池液位',
      unit: '%',
      direction: 'low',
      band: band(t.suLevelLow),
      value: (d) => d.SU.levelPct,
    },
    {
      key: 'pu-flow',
      device: 'PU-01',
      label: '泵流量',
      unit: 'm³/h',
      direction: 'low',
      band: band(t.puFlow),
      value: (d) => d.PU.flowM3h,
    },
    {
      key: 'pu-pressure',
      device: 'PU-01',
      label: '旋流器入口压力',
      unit: 'kPa',
      direction: 'low',
      band: band(t.puPressure),
      value: (d) => d.PU.pressureKpa,
    },
    {
      key: 'cy-p80',
      device: 'CY-01',
      label: '溢流 P80',
      unit: 'μm',
      direction: 'high',
      band: band(t.cyP80),
      value: (d) => d.CY.p80Um,
    },
    {
      key: 'fd-feed-low',
      device: 'FD-01',
      label: '新给矿量',
      unit: 't/h',
      direction: 'low',
      band: band(t.fdFeedLow),
      value: (d) => d.FD.feedDryTph,
    },
    {
      key: 'fd-feed-high',
      device: 'FD-01',
      label: '新给矿量',
      unit: 't/h',
      direction: 'high',
      band: band(t.fdFeedHigh),
      value: (d) => d.FD.feedDryTph,
    },
  ];
}

/** Hysteresis: enter thresholds when improving from a lower level, recover thresholds when already there. */
export function evaluateRuleLevel(rule: MetricRule, value: number, current: DeviceStatus): DeviceStatus {
  const { band: b, direction } = rule;
  const high = direction === 'high';
  const at = (threshold: number) => (high ? value >= threshold : value <= threshold);

  if (current === 'error') {
    if (at(b.errorRecover)) return 'error';
    if (at(b.warnRecover)) return 'warning';
    return 'running';
  }
  if (current === 'warning') {
    if (at(b.errorEnter)) return 'error';
    if (at(b.warnRecover)) return 'warning';
    return 'running';
  }
  if (at(b.errorEnter)) return 'error';
  if (at(b.warnEnter)) return 'warning';
  return 'running';
}

const rank: Record<DeviceStatus, number> = { running: 0, offline: 0, warning: 1, error: 2 };

export function worstStatus(levels: DeviceStatus[]): DeviceStatus {
  return levels.reduce<DeviceStatus>((worst, level) => (rank[level] > rank[worst] ? level : worst), 'running');
}

export function describeRule(rule: MetricRule, value: number): string {
  const limit = rule.direction === 'high' ? rule.band.errorEnter : rule.band.errorEnter;
  const rounding = rule.unit === 'mm/s' ? 2 : 1;
  return `${rule.label} ${value.toFixed(rounding)} ${rule.unit}（演示${rule.direction === 'high' ? '上限' : '下限'} ${limit}）`;
}
