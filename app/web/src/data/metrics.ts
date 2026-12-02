import type { DeviceId, Snapshot } from '@mdt/sim';
import { DEVICES } from './deviceRegistry.ts';

export interface MetricRow {
  label: string;
  value: string;
  unit: string;
  note?: string;
}

const n = (value: number, digits = 1) => value.toFixed(digits);

export function deviceMetrics(id: DeviceId, s: Snapshot): MetricRow[] {
  const d = s.devices;
  switch (id) {
    case 'BN-01':
      return [
        { label: '给矿干固体（共用输入）', value: n(d.FD.feedDryTph), unit: 't/h', note: '与给料机共用同一模拟输入' },
        { label: '料位', value: '未建模', unit: '', note: '示意，无独立传感器数据' },
        { label: '边界', value: '上游破碎产品', unit: '', note: DEVICES['BN-01'].modeledNote },
      ];
    case 'FD-01':
      return [
        { label: '新给矿量', value: n(d.FD.feedDryTph), unit: 't/h 干固体' },
        { label: '边缘流量', value: n(s.edges.find((e) => e.id === 'bin-fd')?.solidsTph ?? 0), unit: 't/h' },
      ];
    case 'BM-01':
      return [
        { label: '功率', value: n(d.BM.powerKw), unit: 'kW', note: '演示模型' },
        { label: '轴承温度', value: n(d.BM.bearingTempC), unit: '°C' },
        { label: '振动速度', value: n(d.BM.vibrationMmS, 2), unit: 'mm/s' },
        { label: '转速', value: n(d.BM.speedRpm, 0), unit: 'rpm', note: '设定值' },
        { label: '排矿固体', value: n(d.BM.dischargeSolidsTph), unit: 't/h' },
        { label: '筒体固体库存', value: n(d.BM.solidsT), unit: 't' },
      ];
    case 'SU-01':
      return [
        { label: '液位', value: n(d.SU.levelPct), unit: '%' },
        { label: '矿浆体积', value: n(d.SU.volumeM3), unit: 'm³' },
        { label: '固体质量分数', value: n(d.SU.solidsMassPct), unit: '%' },
        { label: '固体库存', value: n(d.SU.solidsT), unit: 't' },
        { label: '水库存', value: n(d.SU.waterT), unit: 't' },
        { label: '假设容量', value: n(d.SU.capacityM3, 0), unit: 'm³', note: '演示假设' },
      ];
    case 'PU-01':
      return [
        { label: '流量', value: n(d.PU.flowM3h), unit: 'm³/h' },
        { label: '旋流器入口压力', value: n(d.PU.pressureKpa), unit: 'kPa', note: '含管损估算代理' },
        { label: '功率', value: n(d.PU.powerKw, 2), unit: 'kW', note: '代理公式' },
      ];
    case 'CY-01':
      return [
        { label: '溢流 P80', value: n(d.CY.p80Um), unit: 'μm', note: '简化代理，不是粒度分布' },
        { label: '入口压力', value: n(d.CY.feedPressureKpa), unit: 'kPa' },
        { label: '进料固体', value: n(d.CY.feedSolidsTph), unit: 't/h' },
        { label: '溢流固体', value: n(d.CY.overflowSolidsTph), unit: 't/h' },
        { label: '溢流浓度', value: n(d.CY.overflowSolidsMassPct), unit: '% 质量' },
        { label: '底流返回比例', value: n(d.CY.solidsReturnPct), unit: '%' },
      ];
  }
}

export interface TrendSpec {
  label: string;
  unit: string;
  value: (s: Snapshot) => number | null;
  color: string;
  note?: string;
}

export function trendFor(id: DeviceId): TrendSpec | null {
  switch (id) {
    case 'BM-01':
      return { label: '轴承温度', unit: '°C', value: (s) => s.devices.BM.bearingTempC, color: '#E6AD51' };
    case 'SU-01':
      return { label: '矿浆池液位', unit: '%', value: (s) => s.devices.SU.levelPct, color: '#67B8E8' };
    case 'PU-01':
      return { label: '旋流器入口压力', unit: 'kPa', value: (s) => s.devices.PU.pressureKpa, color: '#67B8E8' };
    case 'CY-01':
      return { label: '溢流 P80', unit: 'μm', value: (s) => s.devices.CY.p80Um, color: '#E6AD51' };
    case 'FD-01':
      return { label: '新给矿量', unit: 't/h', value: (s) => s.devices.FD.feedDryTph, color: '#4FB58A' };
    case 'BN-01':
      return {
        label: '给矿干固体（共用输入）',
        unit: 't/h',
        value: (s) => s.devices.FD.feedDryTph,
        color: '#4FB58A',
        note: '与板式给料机共用同一模拟给矿输入；不是独立料位测量。',
      };
  }
}
