import { mergeConfig, type DeepPartial, type SimConfig } from './config.ts';
import {
  createMetricRules,
  describeRule,
  DEVICE_ORDER,
  DEVICE_NAMES,
  evaluateRuleLevel,
  worstStatus,
  type MetricRule,
} from './status.ts';
import type {
  Alert,
  DeviceId,
  DeviceStatus,
  DemoEvent,
  EdgeFlow,
  Inputs,
  Snapshot,
  Totals,
} from './types.ts';

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const round = (v: number, digits = 2) => {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
};
const relax = (current: number, target: number, tauSec: number, dtSec: number) =>
  current + (target - current) * Math.min(1, dtSec / Math.max(1, tauSec));

const MAX_ALERTS = 50;
const rank: Record<DeviceStatus, number> = { running: 0, offline: 0, warning: 1, error: 2 };

interface MetricState {
  level: DeviceStatus;
  pending: DeviceStatus | null;
  timer: number;
}

interface EventState {
  event: DemoEvent;
  remainingSec: number;
}

export interface SimulatorOptions {
  config?: DeepPartial<SimConfig>;
}

export class MineralSimulator {
  readonly config: SimConfig;
  private readonly rules: MetricRule[];
  private inputs: Inputs;
  private millSolids = 0;
  private millWater = 0;
  private sumpSolids = 0;
  private sumpWater = 0;
  private bearingTempC = 0;
  private vibrationMmS = 0;
  private p80Um = 0;
  private solidsReturnFraction = 0;
  private tickCount = 0;
  private timeSec = 0;
  private alertCounter = 0;
  private alerts: Alert[] = [];
  private events: EventState[] = [];
  private metricStates = new Map<string, MetricState>();
  private deviceLevels = {} as Record<DeviceId, DeviceStatus>;
  private totals: Totals = this.emptyTotals();
  private pumpScaleOverride = 1;

  // Effective rates of the last tick (t/h), used for the shared snapshot edges.
  private last = {
    dischargeSolidsTph: 180,
    dischargeWaterTph: 60,
    pumpSolidsTph: 180,
    pumpWaterTph: 120,
    pumpFlowM3h: 186.67,
    pumpPressureKpa: 100,
    underflowSolidsTph: 120,
    underflowWaterTph: 40,
    overflowSolidsTph: 60,
    overflowWaterTph: 80,
  };

  constructor(options: SimulatorOptions = {}) {
    this.config = mergeConfig(options.config);
    this.rules = createMetricRules(this.config);
    this.inputs = { ...this.config.inputs };
    this.reset();
  }

  private emptyTotals(): Totals {
    return {
      ticks: 0,
      solidsInT: 0,
      waterInT: 0,
      overflowSolidsT: 0,
      overflowWaterT: 0,
      sumpOverflowSolidsT: 0,
      sumpOverflowWaterT: 0,
      energyKwh: 0,
    };
  }

  /** Restores the configured initial state, inputs, events, alerts and timers. */
  reset(): void {
    const c = this.config;
    this.inputs = { ...c.inputs };
    this.millSolids = c.initial.millSolidsT;
    this.millWater = c.initial.millWaterT;
    this.sumpSolids = c.initial.sumpSolidsT;
    this.sumpWater = c.initial.sumpWaterT;
    this.bearingTempC = c.initial.bearingTempC;
    this.vibrationMmS = c.initial.vibrationMmS;
    this.p80Um = c.initial.p80Um;
    this.solidsReturnFraction = c.solidsReturnFraction;
    this.tickCount = 0;
    this.timeSec = 0;
    this.alertCounter = 0;
    this.alerts = [];
    this.events = [];
    this.totals = this.emptyTotals();
    this.pumpScaleOverride = 1;
    this.last = {
      dischargeSolidsTph: 180,
      dischargeWaterTph: 60,
      pumpSolidsTph: 180,
      pumpWaterTph: 120,
      pumpFlowM3h: 186.67,
      pumpPressureKpa: 100,
      underflowSolidsTph: 120,
      underflowWaterTph: 40,
      overflowSolidsTph: 60,
      overflowWaterTph: 80,
    };
    this.metricStates.clear();
    for (const rule of this.rules) {
      const value = rule.value(this.buildSnapshot().devices);
      const level = evaluateRuleLevel(rule, value, 'running');
      this.metricStates.set(rule.key, { level, pending: null, timer: 0 });
    }
    this.deviceLevels = this.computeDeviceLevels();
    // Initial abnormal conditions raise an alert at t=0 so the UI never hides them.
    for (const id of DEVICE_ORDER) {
      if (this.deviceLevels[id] !== 'running') this.pushAlert(id, this.deviceLevels[id], 0);
    }
  }

  setInputs(patch: Partial<Inputs>): void {
    this.inputs = {
      feedDryTph: Math.max(0, patch.feedDryTph ?? this.inputs.feedDryTph),
      millWaterTph: Math.max(0, patch.millWaterTph ?? this.inputs.millWaterTph),
      sumpWaterTph: Math.max(0, patch.sumpWaterTph ?? this.inputs.sumpWaterTph),
    };
  }

  setPumpScaleOverride(scale: number): void {
    this.pumpScaleOverride = clamp(scale, 0, 1);
  }

  inject(event: DemoEvent): void {
    const duration = this.durationFor(event);
    const existing = this.events.find((e) => e.event === event);
    if (existing) existing.remainingSec = duration;
    else this.events.push({ event, remainingSec: duration });
  }

  clearEvents(): void {
    this.events = [];
  }

  activeEvents(): { event: DemoEvent; remainingSec: number }[] {
    return this.events.map((e) => ({ event: e.event, remainingSec: round(e.remainingSec, 1) }));
  }

  getInventory(): { solidsT: number; waterT: number; totalT: number } {
    const solidsT = this.millSolids + this.sumpSolids;
    const waterT = this.millWater + this.sumpWater;
    return { solidsT, waterT, totalT: solidsT + waterT };
  }

  /** Metric levels by rule key; useful for tests and diagnostics. */
  getMetricLevels(): Record<string, DeviceStatus> {
    return Object.fromEntries([...this.metricStates].map(([key, state]) => [key, state.level]));
  }

  private durationFor(event: DemoEvent): number {
    const d = this.config.events.durationSec;
    return event === 'pump-flow-drop' ? d.pump : event === 'bearing-heat' ? d.bearing : d.classification;
  }

  step(dtSeconds = 1): Snapshot {
    if (dtSeconds <= 0) return this.snapshot();
    const dt = dtSeconds / 3600;
    const c = this.config;
    const active = (event: DemoEvent) => this.events.some((e) => e.event === event);

    // 1. Mill discharge from the hold-up at the start of the tick.
    const dMs = Math.min(Math.max(0, c.millDischargeCoefficient * this.millSolids) * dt, this.millSolids);
    const dMw = Math.min(Math.max(0, c.millDischargeCoefficient * this.millWater) * dt, this.millWater);
    this.millSolids -= dMs;
    this.millWater -= dMw;
    this.last.dischargeSolidsTph = dMs / dt;
    this.last.dischargeWaterTph = dMw / dt;

    // 2. Sump pump before the mill discharge arrives (semi-implicit, exact fixed point).
    const pumpScale = (active('pump-flow-drop') ? c.events.pumpScale : 1) * this.pumpScaleOverride;
    const dPs = Math.min(Math.max(0, c.sumpDischargeCoefficient * this.sumpSolids * pumpScale) * dt, this.sumpSolids);
    const dPw = Math.min(Math.max(0, c.sumpDischargeCoefficient * this.sumpWater * pumpScale) * dt, this.sumpWater);
    this.sumpSolids -= dPs;
    this.sumpWater -= dPw;

    // 3. External feed and make-up water, then the mill discharge into the sump.
    const feedIn = this.inputs.feedDryTph * dt;
    const millWaterIn = this.inputs.millWaterTph * dt;
    const sumpWaterIn = this.inputs.sumpWaterTph * dt;
    this.millSolids += feedIn;
    this.millWater += millWaterIn;
    this.sumpSolids += dMs;
    this.sumpWater += dMw + sumpWaterIn;
    this.totals.solidsInT += feedIn;
    this.totals.waterInT += millWaterIn + sumpWaterIn;

    const pumpSolidsTph = dPs / dt;
    const pumpWaterTph = dPw / dt;
    const flowM3h = pumpSolidsTph / c.solidsDensityTPerM3 + pumpWaterTph / c.waterDensityTPerM3;
    this.last.pumpSolidsTph = pumpSolidsTph;
    this.last.pumpWaterTph = pumpWaterTph;
    this.last.pumpFlowM3h = flowM3h;
    this.last.pumpPressureKpa = flowM3h < 0.5 ? 0 : clamp(100 * (flowM3h / c.pumpNominalM3h) ** 2, 0, 180);

    // 4. Cyclone split; underflow returns to the mill in the same tick.
    const targetReturn = active('classification-fault') ? c.events.classificationReturnFraction : c.solidsReturnFraction;
    this.solidsReturnFraction = relax(this.solidsReturnFraction, targetReturn, 10, dtSeconds);
    const underS = dPs * this.solidsReturnFraction;
    const overS = dPs - underS;
    const underW = dPw * c.waterReturnFraction;
    const overW = dPw - underW;
    this.millSolids += underS;
    this.millWater += underW;
    this.totals.overflowSolidsT += overS;
    this.totals.overflowWaterT += overW;
    this.last.underflowSolidsTph = underS / dt;
    this.last.underflowWaterTph = underW / dt;
    this.last.overflowSolidsTph = overS / dt;
    this.last.overflowWaterTph = overW / dt;

    // 5. Explicit sump overflow keeps independent mass balance.
    const volumeM3 = this.sumpSolids / c.solidsDensityTPerM3 + this.sumpWater / c.waterDensityTPerM3;
    if (volumeM3 > c.sumpCapacityM3) {
      const fraction = (volumeM3 - c.sumpCapacityM3) / volumeM3;
      const lostSolids = this.sumpSolids * fraction;
      const lostWater = this.sumpWater * fraction;
      this.sumpSolids -= lostSolids;
      this.sumpWater -= lostWater;
      this.totals.sumpOverflowSolidsT += lostSolids;
      this.totals.sumpOverflowWaterT += lostWater;
    }

    // 6. Simplified mill, sensor and particle-size proxies (not OEM curves).
    const millPower = clamp(c.millPowerKw * Math.sqrt(clamp(this.millSolids / c.initial.millSolidsT, 0, 1.5)), 0, 750);
    this.totals.energyKwh += millPower * dt;
    const bearingTarget =
      c.initial.bearingTempC + 4 * (millPower / c.millPowerKw) + (active('bearing-heat') ? c.events.bearingTempAddC : 0);
    const vibrationTarget =
      c.initial.vibrationMmS + 0.5 * (millPower / c.millPowerKw) + (active('bearing-heat') ? c.events.bearingVibrationAdd : 0);
    this.bearingTempC = relax(this.bearingTempC, bearingTarget, c.dynamics.bearingTauSec, dtSeconds);
    this.vibrationMmS = relax(this.vibrationMmS, vibrationTarget, c.dynamics.vibrationTauSec, dtSeconds);
    const p80Target =
      c.initial.p80Um +
      (active('classification-fault') ? c.events.classificationP80AddUm : 0) +
      Math.max(0, this.inputs.feedDryTph / c.inputs.feedDryTph - 1) * 8;
    this.p80Um = relax(this.p80Um, p80Target, c.dynamics.p80TauSec, dtSeconds);

    // 7. Clock and event timers.
    this.tickCount += 1;
    this.totals.ticks = this.tickCount;
    this.timeSec += dtSeconds;
    for (const e of this.events) e.remainingSec -= dtSeconds;
    this.events = this.events.filter((e) => e.remainingSec > 0);

    const snapshot = this.buildSnapshot();
    this.updateStatuses(snapshot, dtSeconds);
    return snapshot;
  }

  snapshot(): Snapshot {
    const s = this.buildSnapshot();
    s.status = {
      overall: worstStatus(Object.values(this.deviceLevels)),
      byId: { ...this.deviceLevels },
    };
    return s;
  }

  private buildSnapshot(): Snapshot {
    const c = this.config;
    const volumeM3 = this.sumpSolids / c.solidsDensityTPerM3 + this.sumpWater / c.waterDensityTPerM3;
    const levelPct = clamp((volumeM3 / c.sumpCapacityM3) * 100, 0, 100);
    const slurryT = this.sumpSolids + this.sumpWater;
    const solidsMassPct = slurryT > 0 ? (this.sumpSolids / slurryT) * 100 : 0;
    const feed = this.inputs.feedDryTph;
    const millPower = clamp(c.millPowerKw * Math.sqrt(clamp(this.millSolids / c.initial.millSolidsT, 0, 1.5)), 0, 750);
    const pumpPressure = this.last.pumpPressureKpa;
    const pumpPower =
      this.last.pumpFlowM3h < 0.5 ? 0 : 22 * (this.last.pumpFlowM3h / c.pumpNominalM3h) * Math.sqrt(pumpPressure / 100);
    const overflowT = this.last.overflowSolidsTph + this.last.overflowWaterTph;
    const underS = round(Math.max(0, this.last.underflowSolidsTph));
    const underW = round(Math.max(0, this.last.underflowWaterTph));
    const overS = round(Math.max(0, this.last.overflowSolidsTph));
    const overW = round(Math.max(0, this.last.overflowWaterTph));
    const p80 = clamp(this.p80Um, 1, 400);
    const devices: Snapshot['devices'] = {
      BN: { levelPct: null, modeled: false },
      FD: { feedDryTph: round(feed) },
      BM: {
        powerKw: round(millPower, 1),
        speedRpm: c.millSpeedRpm,
        speedIsSetting: true,
        bearingTempC: round(this.bearingTempC, 1),
        vibrationMmS: round(this.vibrationMmS, 2),
        solidsT: round(this.millSolids, 3),
        waterT: round(this.millWater, 3),
        dischargeSolidsTph: round(Math.max(0, this.last.dischargeSolidsTph)),
        dischargeWaterTph: round(Math.max(0, this.last.dischargeWaterTph)),
      },
      SU: {
        solidsT: round(this.sumpSolids, 3),
        waterT: round(this.sumpWater, 3),
        volumeM3: round(volumeM3, 2),
        levelPct: round(levelPct, 1),
        solidsMassPct: round(solidsMassPct, 1),
        capacityM3: c.sumpCapacityM3,
      },
      PU: {
        flowM3h: round(this.last.pumpFlowM3h, 1),
        pressureKpa: round(pumpPressure, 1),
        powerKw: round(pumpPower, 2),
        running: this.last.pumpFlowM3h > 5,
      },
      CY: {
        feedSolidsTph: round(underS + overS),
        feedWaterTph: round(underW + overW),
        feedM3h: round(this.last.pumpFlowM3h, 1),
        feedPressureKpa: round(pumpPressure, 1),
        underflowSolidsTph: underS,
        underflowWaterTph: underW,
        overflowSolidsTph: overS,
        overflowWaterTph: overW,
        overflowSolidsMassPct: overflowT > 0 ? round((this.last.overflowSolidsTph / overflowT) * 100, 1) : 0,
        p80Um: round(p80, 1),
        solidsReturnPct: round(this.solidsReturnFraction * 100, 1),
      },
    };

    const solidsTph = (v: number) => round(Math.max(0, v), 2);
    const edges: EdgeFlow[] = [
      {
        id: 'bin-fd',
        from: 'BN-01.out',
        to: 'FD-01.in',
        stream: 'feed',
        solidsTph: solidsTph(feed),
        waterTph: 0,
        m3h: round(feed / c.solidsDensityTPerM3, 2),
      },
      {
        id: 'fd-bm',
        from: 'FD-01.out',
        to: 'BM-01.feed',
        stream: 'feed',
        solidsTph: solidsTph(feed),
        waterTph: 0,
        m3h: round(feed / c.solidsDensityTPerM3, 2),
      },
      {
        id: 'water-mill',
        from: 'WATER.mill',
        to: 'BM-01.water',
        stream: 'water',
        solidsTph: 0,
        waterTph: round(this.inputs.millWaterTph),
        m3h: round(this.inputs.millWaterTph, 2),
      },
      {
        id: 'mill-su',
        from: 'BM-01.discharge',
        to: 'SU-01.in',
        stream: 'slurry',
        solidsTph: solidsTph(this.last.dischargeSolidsTph),
        waterTph: solidsTph(this.last.dischargeWaterTph),
        m3h: round(this.last.dischargeSolidsTph / c.solidsDensityTPerM3 + this.last.dischargeWaterTph, 2),
      },
      {
        id: 'water-sump',
        from: 'WATER.sump',
        to: 'SU-01.water',
        stream: 'water',
        solidsTph: 0,
        waterTph: round(this.inputs.sumpWaterTph),
        m3h: round(this.inputs.sumpWaterTph, 2),
      },
      {
        id: 'su-pu',
        from: 'SU-01.out',
        to: 'PU-01.suction',
        stream: 'slurry',
        solidsTph: solidsTph(this.last.pumpSolidsTph),
        waterTph: solidsTph(this.last.pumpWaterTph),
        m3h: round(this.last.pumpFlowM3h, 2),
      },
      {
        id: 'pu-cy',
        from: 'PU-01.discharge',
        to: 'CY-01.feed',
        stream: 'slurry',
        solidsTph: solidsTph(this.last.pumpSolidsTph),
        waterTph: solidsTph(this.last.pumpWaterTph),
        m3h: round(this.last.pumpFlowM3h, 2),
      },
      {
        id: 'cy-bm',
        from: 'CY-01.underflow',
        to: 'BM-01.return',
        stream: 'return',
        solidsTph: solidsTph(this.last.underflowSolidsTph),
        waterTph: solidsTph(this.last.underflowWaterTph),
        m3h: round(this.last.underflowSolidsTph / c.solidsDensityTPerM3 + this.last.underflowWaterTph, 2),
      },
      {
        id: 'cy-out',
        from: 'CY-01.overflow',
        to: 'OUTLET',
        stream: 'overflow',
        solidsTph: solidsTph(this.last.overflowSolidsTph),
        waterTph: solidsTph(this.last.overflowWaterTph),
        m3h: round(this.last.overflowSolidsTph / c.solidsDensityTPerM3 + this.last.overflowWaterTph, 2),
      },
    ];

    return {
      tick: this.tickCount,
      simSeconds: this.timeSec,
      inputs: { ...this.inputs },
      status: { overall: 'running', byId: { ...this.deviceLevels } },
      devices,
      edges,
      kpi: {
        feedDryTph: round(feed),
        overflowDryTph: round(overS),
        millPowerKw: round(millPower, 1),
        p80Um: round(p80, 1),
        circulatingLoadPct: feed > 0 ? round(underS / feed * 100, 1) : null,
        levelPct: round(levelPct, 1),
        specificEnergyKwhPerT: feed > 0 ? round(millPower / feed, 2) : null,
      },
      alerts: [...this.alerts],
      activeEvents: this.activeEvents(),
      totals: { ...this.totals },
    };
  }

  private computeDeviceLevels(): Record<DeviceId, DeviceStatus> {
    const levels = {} as Record<DeviceId, DeviceStatus>;
    for (const id of DEVICE_ORDER) levels[id] = 'running';
    for (const rule of this.rules) {
      const state = this.metricStates.get(rule.key);
      if (!state) continue;
      if (rank[state.level] > rank[levels[rule.device]]) levels[rule.device] = state.level;
    }
    return levels;
  }

  private updateStatuses(snapshot: Snapshot, dtSeconds: number): void {
    const enter = this.config.alert.enterSeconds;
    const recover = this.config.alert.recoverSeconds;
    for (const rule of this.rules) {
      const state = this.metricStates.get(rule.key);
      if (!state) continue;
      const value = rule.value(snapshot.devices);
      const target = evaluateRuleLevel(rule, value, state.level);
      if (target === state.level) {
        state.pending = null;
        state.timer = 0;
        continue;
      }
      if (state.pending !== target) {
        state.pending = target;
        state.timer = dtSeconds;
      } else {
        state.timer += dtSeconds;
      }
      const needed = rank[target] > rank[state.level] ? enter : recover;
      if (state.timer >= needed) {
        state.level = target;
        state.pending = null;
        state.timer = 0;
      }
    }
    const next = this.computeDeviceLevels();
    for (const id of DEVICE_ORDER) {
      const previous = this.deviceLevels[id];
      const current = next[id];
      if (previous !== current) {
        this.pushAlert(id, current, this.timeSec);
        this.deviceLevels[id] = current;
      }
    }
    snapshot.status = {
      overall: worstStatus(Object.values(this.deviceLevels)),
      byId: { ...this.deviceLevels },
    };
    this.alerts = this.alerts.slice(-MAX_ALERTS);
    snapshot.alerts = [...this.alerts];
  }

  private pushAlert(deviceId: DeviceId, level: DeviceStatus, ts: number): void {
    const devices = this.buildSnapshot().devices;
    if (level === 'running') {
      this.alerts.push({
        id: `${deviceId}-${++this.alertCounter}`,
        ts,
        deviceId,
        severity: 'info',
        message: `${DEVICE_NAMES[deviceId]}恢复正常运行`,
      });
      return;
    }
    const parts = this.rules
      .filter((rule) => rule.device === deviceId)
      .map((rule) => ({ rule, level: this.metricStates.get(rule.key)?.level ?? 'running', value: rule.value(devices) }))
      .filter((entry) => entry.level === level)
      .map((entry) => describeRule(entry.rule, entry.value));
    this.alerts.push({
      id: `${deviceId}-${++this.alertCounter}`,
      ts,
      deviceId,
      severity: level === 'error' ? 'error' : 'warning',
      message: parts.length ? `${DEVICE_NAMES[deviceId]}：${parts.join('；')}` : `${DEVICE_NAMES[deviceId]}状态变化`,
    });
  }
}
