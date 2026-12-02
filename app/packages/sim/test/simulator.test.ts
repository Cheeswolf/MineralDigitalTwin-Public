import { describe, expect, it } from 'vitest';
import {
  BASELINE_KPI,
  MineralSimulator,
  SIM_CONFIG,
  createMetricRules,
  evaluateRuleLevel,
  type DeviceId,
  type Snapshot,
} from '../src/index.ts';

const run = (sim: MineralSimulator, seconds: number) => {
  let s = sim.step(1);
  for (let i = 1; i < seconds; i++) s = sim.step(1);
  return s;
};

const finite = (snapshot: Snapshot) => {
  const walk = (v: unknown): boolean => {
    if (typeof v === 'number') return Number.isFinite(v);
    if (Array.isArray(v)) return v.every(walk);
    if (v && typeof v === 'object') return Object.values(v).every(walk);
    return true;
  };
  return walk(snapshot);
};

const nonNegative = (snapshot: Snapshot) => {
  const check = (v: unknown): boolean => {
    if (typeof v === 'number') return v >= 0;
    if (Array.isArray(v)) return v.every(check);
    if (v && typeof v === 'object') return Object.values(v).every(check);
    return true;
  };
  // Status words are strings; only numeric metrics are inspected.
  return check(snapshot.devices) && check(snapshot.kpi) && check(snapshot.totals) && check(snapshot.edges);
};

const conservation = (sim: MineralSimulator, initial: { solidsT: number; waterT: number }, s: Snapshot) => {
  const inv = sim.getInventory();
  const solidsDelta = inv.solidsT - initial.solidsT;
  const solidsBalance = s.totals.solidsInT - s.totals.overflowSolidsT - s.totals.sumpOverflowSolidsT;
  const waterDelta = inv.waterT - initial.waterT;
  const waterBalance = s.totals.waterInT - s.totals.overflowWaterT - s.totals.sumpOverflowWaterT;
  return {
    solidsError: Math.abs(solidsDelta - solidsBalance),
    waterError: Math.abs(waterDelta - waterBalance),
    solidsTolerance: Math.max(1e-6, 1e-8 * s.totals.solidsInT),
    waterTolerance: Math.max(1e-6, 1e-8 * s.totals.waterInT),
  };
};

describe('T01 steady state and units', () => {
  it('matches the Task 002 baseline after one minute', () => {
    const sim = new MineralSimulator();
    const s = run(sim, 60);
    expect(s.kpi.feedDryTph).toBeCloseTo(BASELINE_KPI.feedDryTph, 1);
    expect(s.kpi.overflowDryTph).toBeCloseTo(BASELINE_KPI.overflowDryTph, 1);
    expect(s.kpi.millPowerKw).toBeCloseTo(BASELINE_KPI.millPowerKw, 0);
    expect(s.kpi.p80Um).toBeCloseTo(BASELINE_KPI.p80Um, 1);
    expect(s.kpi.circulatingLoadPct).toBeCloseTo(BASELINE_KPI.circulatingLoadPct, 0);
    expect(s.kpi.levelPct).toBeCloseTo(BASELINE_KPI.levelPct, 1);
    expect(s.kpi.specificEnergyKwhPerT).toBeCloseTo(BASELINE_KPI.specificEnergyKwhPerT, 1);
    expect(s.devices.CY.overflowSolidsMassPct).toBeCloseTo(42.9, 0);
    expect(s.inputs.millWaterTph + s.inputs.sumpWaterTph).toBe(80);
    expect(s.totals.waterInT).toBeCloseTo(80 / 60, 3);
    expect(s.status.overall).toBe('running');
  });
});

describe('T02 independent solids and water conservation', () => {
  it('conserves solids and water separately over 3600 ticks', () => {
    const sim = new MineralSimulator();
    const initial = sim.getInventory();
    const s = run(sim, 3600);
    const c = conservation(sim, initial, s);
    expect(c.solidsError).toBeLessThanOrEqual(c.solidsTolerance);
    expect(c.waterError).toBeLessThanOrEqual(c.waterTolerance);
    expect(s.totals.solidsInT).toBeCloseTo(60, 3);
    expect(s.totals.waterInT).toBeCloseTo(80, 3);
    expect(s.totals.overflowSolidsT).toBeCloseTo(60, 3);
    expect(s.totals.overflowWaterT).toBeCloseTo(80, 3);
  });

  it('conserves both materials with combined events', () => {
    const sim = new MineralSimulator();
    const initial = sim.getInventory();
    let s = sim.step(1);
    for (let t = 2; t <= 3600; t++) {
      if (t === 300) sim.inject('pump-flow-drop');
      if (t === 600) sim.inject('bearing-heat');
      if (t === 900) sim.inject('classification-fault');
      if (t === 1300) sim.clearEvents();
      s = sim.step(1);
    }
    const c = conservation(sim, initial, s);
    expect(c.solidsError).toBeLessThanOrEqual(c.solidsTolerance);
    expect(c.waterError).toBeLessThanOrEqual(c.waterTolerance);
    expect(finite(s)).toBe(true);
    expect(nonNegative(s)).toBe(true);
  });

  it('handles zero feed and zero pump flow without negatives or NaN', () => {
    const sim = new MineralSimulator();
    sim.setInputs({ feedDryTph: 0 });
    sim.setPumpScaleOverride(0);
    const initial = sim.getInventory();
    const s = run(sim, 1800);
    const c = conservation(sim, initial, s);
    expect(finite(s)).toBe(true);
    expect(nonNegative(s)).toBe(true);
    expect(s.kpi.feedDryTph).toBe(0);
    expect(s.kpi.circulatingLoadPct).toBeNull();
    expect(s.kpi.specificEnergyKwhPerT).toBeNull();
    expect(s.devices.PU.flowM3h).toBe(0);
    expect(s.totals.sumpOverflowSolidsT + s.totals.sumpOverflowWaterT).toBeGreaterThan(0);
    expect(c.solidsError).toBeLessThanOrEqual(c.solidsTolerance);
    expect(c.waterError).toBeLessThanOrEqual(c.waterTolerance);
  });

  it('keeps every tick finite and non-negative during a pump event', () => {
    const sim = new MineralSimulator();
    sim.inject('pump-flow-drop');
    for (let t = 0; t < 600; t++) {
      const s = sim.step(1);
      expect(finite(s)).toBe(true);
      expect(nonNegative(s)).toBe(true);
    }
  });
});

describe('T03 events and recovery', () => {
  it('pump flow drop raises the level, lowers pressure and overflow, then recovers', () => {
    const sim = new MineralSimulator();
    const base = run(sim, 60);
    sim.inject('pump-flow-drop');
    const during = run(sim, 60);
    expect(during.devices.PU.pressureKpa).toBeLessThan(base.devices.PU.pressureKpa * 0.5);
    expect(during.devices.SU.levelPct).toBeGreaterThan(base.devices.SU.levelPct);
    expect(during.kpi.overflowDryTph).toBeLessThan(base.kpi.overflowDryTph - 10);
    expect(during.status.byId['PU-01']).not.toBe('running');
    expect(during.alerts.some((a) => a.deviceId === 'PU-01')).toBe(true);
    sim.clearEvents();
    const recovered = run(sim, 900);
    expect(Math.abs(recovered.devices.SU.levelPct - base.devices.SU.levelPct)).toBeLessThan(3);
    expect(recovered.status.byId['PU-01']).toBe('running');
  });

  it('bearing heat raises temperature and vibration, then recovers', () => {
    const sim = new MineralSimulator();
    run(sim, 30);
    sim.inject('bearing-heat');
    const during = run(sim, 110);
    expect(during.devices.BM.bearingTempC).toBeGreaterThan(65);
    expect(during.devices.BM.vibrationMmS).toBeGreaterThan(3.5);
    expect(during.status.byId['BM-01']).not.toBe('running');
    expect(during.alerts.some((a) => a.deviceId === 'BM-01')).toBe(true);
    sim.clearEvents();
    const recovered = run(sim, 900);
    expect(recovered.devices.BM.bearingTempC).toBeLessThan(63);
    expect(recovered.status.byId['BM-01']).toBe('running');
  });

  it('classification fault coarsens P80 and recovers', () => {
    const sim = new MineralSimulator();
    run(sim, 30);
    sim.inject('classification-fault');
    const during = run(sim, 120);
    expect(during.kpi.p80Um).toBeGreaterThan(90);
    expect(during.status.byId['CY-01']).not.toBe('running');
    expect(during.alerts.some((a) => a.deviceId === 'CY-01')).toBe(true);
    sim.clearEvents();
    const recovered = run(sim, 900);
    expect(recovered.kpi.p80Um).toBeLessThan(86);
    expect(recovered.status.byId['CY-01']).toBe('running');
  });

  it('waits for the 3 s entry dwell before raising a status', () => {
    const sim = new MineralSimulator();
    run(sim, 30);
    sim.inject('pump-flow-drop');
    const after2 = run(sim, 2);
    expect(after2.status.byId['PU-01']).toBe('running');
    const after3 = sim.step(1);
    expect(after3.status.byId['PU-01']).not.toBe('running');
  });
});

describe('T04 status, hysteresis and reset', () => {
  const rules = createMetricRules(SIM_CONFIG);
  const temp = rules.find((r) => r.key === 'bm-temp')!;

  it('applies hysteresis around warning and error bands', () => {
    expect(evaluateRuleLevel(temp, 65, 'running')).toBe('warning');
    expect(evaluateRuleLevel(temp, 64.9, 'running')).toBe('running');
    expect(evaluateRuleLevel(temp, 64, 'warning')).toBe('warning');
    expect(evaluateRuleLevel(temp, 62.9, 'warning')).toBe('running');
    expect(evaluateRuleLevel(temp, 70, 'warning')).toBe('error');
    expect(evaluateRuleLevel(temp, 69, 'error')).toBe('error');
    expect(evaluateRuleLevel(temp, 67.9, 'error')).toBe('warning');
    expect(evaluateRuleLevel(temp, 56, 'error')).toBe('running');
  });

  it('reports an initial abnormal condition at t=0', () => {
    const sim = new MineralSimulator({
      config: { initial: { bearingTempC: 72 } },
    });
    const s = sim.snapshot();
    expect(s.status.byId['BM-01']).not.toBe('running');
    expect(s.alerts.length).toBeGreaterThan(0);
    expect(s.alerts[0].severity).not.toBe('info');
  });

  it('resets inputs, inventories, events, alerts and the clock', () => {
    const sim = new MineralSimulator();
    sim.setInputs({ feedDryTph: 40 });
    sim.setPumpScaleOverride(0);
    sim.inject('pump-flow-drop');
    run(sim, 120);
    expect(sim.getInventory().totalT).not.toBe(220);
    sim.reset();
    const s = sim.snapshot();
    expect(s.tick).toBe(0);
    expect(s.simSeconds).toBe(0);
    expect(s.inputs.feedDryTph).toBe(60);
    expect(s.alerts).toHaveLength(0);
    expect(s.activeEvents).toHaveLength(0);
    expect(s.status.overall).toBe('running');
    expect(s.devices.PU.flowM3h).toBeCloseTo(186.7, 0);
    expect(sim.getInventory().totalT).toBeCloseTo(220, 6);
  });

  it('replays identically with the same event schedule', () => {
    const script = (sim: MineralSimulator) => {
      const out: string[] = [];
      for (let t = 0; t < 600; t++) {
        if (t === 30) sim.inject('pump-flow-drop');
        if (t === 90) sim.inject('bearing-heat');
        if (t === 200) sim.clearEvents();
        if (t === 300) sim.inject('classification-fault');
        out.push(JSON.stringify(sim.step(1)));
      }
      return out;
    };
    expect(script(new MineralSimulator())).toEqual(script(new MineralSimulator()));
  });

  it('keeps the alert history bounded', () => {
    const sim = new MineralSimulator();
    for (let i = 0; i < 20; i++) {
      sim.inject('pump-flow-drop');
      run(sim, 6);
      sim.clearEvents();
      run(sim, 12);
    }
    expect(sim.snapshot().alerts.length).toBeLessThanOrEqual(50);
  });
});

describe('T05 one snapshot for every consumer', () => {
  it('keeps KPI, devices and edges consistent', () => {
    const sim = new MineralSimulator();
    sim.inject('pump-flow-drop');
    const s = run(sim, 20);
    expect(s.kpi.feedDryTph).toBe(s.inputs.feedDryTph);
    expect(s.kpi.overflowDryTph).toBe(s.devices.CY.overflowSolidsTph);
    expect(s.kpi.levelPct).toBe(s.devices.SU.levelPct);
    expect(s.kpi.millPowerKw).toBe(s.devices.BM.powerKw);
    expect(s.kpi.p80Um).toBe(s.devices.CY.p80Um);
    const edge = (id: string) => s.edges.find((e) => e.id === id)!;
    expect(edge('mill-su').solidsTph).toBe(s.devices.BM.dischargeSolidsTph);
    expect(edge('su-pu').m3h).toBeCloseTo(s.devices.PU.flowM3h, 1);
    expect(edge('pu-cy').solidsTph).toBe(edge('su-pu').solidsTph);
    expect(edge('cy-bm').solidsTph).toBe(s.devices.CY.underflowSolidsTph);
    expect(edge('cy-out').solidsTph).toBe(s.devices.CY.overflowSolidsTph);
    expect(new Set(s.edges.map((e) => e.id)).size).toBe(s.edges.length);
    expect(s.edges).toHaveLength(9);
    expect(s.totals.ticks).toBe(s.tick);
  });

  it('does not expose fabricated measurements for unmodelled values', () => {
    const s = new MineralSimulator().snapshot();
    expect(s.devices.BN.levelPct).toBeNull();
    expect(s.devices.BN.modeled).toBe(false);
    expect(s.devices.BM.speedIsSetting).toBe(true);
    expect(s.devices.PU.pressureKpa).toBe(s.devices.CY.feedPressureKpa);
  });
});
