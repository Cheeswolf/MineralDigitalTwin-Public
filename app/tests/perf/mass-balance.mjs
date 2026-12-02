// T02 evidence: per-tick, per-material mass balance for every scenario.
import fs from 'node:fs';
import path from 'node:path';
import { MineralSimulator } from '../../packages/sim/src/index.ts';

const OUT = path.resolve(import.meta.dirname, '../task-007/mass-balance.json');
const TICKS = 3600;

const scenarios = [
  { id: 'normal', ticks: TICKS, setup: () => {} },
  { id: 'pump-fault', ticks: TICKS, setup: (sim) => sim.inject('pump-flow-drop') },
  { id: 'bearing-heat', ticks: TICKS, setup: (sim) => sim.inject('bearing-heat') },
  { id: 'classification', ticks: TICKS, setup: (sim) => sim.inject('classification-fault') },
  {
    id: 'combined',
    ticks: TICKS,
    setup: (sim) => {
      sim.inject('pump-flow-drop');
      sim.inject('bearing-heat');
      sim.inject('classification-fault');
    },
  },
  { id: 'zero-feed', ticks: TICKS, setup: (sim) => sim.setInputs({ feedDryTph: 0 }) },
  { id: 'zero-pump', ticks: TICKS, setup: (sim) => sim.setPumpScaleOverride(0) },
  {
    id: 'zero-feed-zero-pump',
    ticks: TICKS,
    setup: (sim) => {
      sim.setInputs({ feedDryTph: 0 });
      sim.setPumpScaleOverride(0);
    },
  },
];

const results = [];
for (const scenario of scenarios) {
  const sim = new MineralSimulator();
  scenario.setup(sim);
  const first = sim.snapshot();
  const initial = sim.getInventory();
  let maxSolidsError = 0;
  let maxWaterError = 0;
  let nonFinite = 0;
  let negative = 0;
  let last = first;
  for (let i = 0; i < scenario.ticks; i++) {
    last = sim.step(1);
    const inv = sim.getInventory();
    const solidsError =
      initial.solidsT + last.totals.solidsInT - last.totals.overflowSolidsT - last.totals.sumpOverflowSolidsT - inv.solidsT;
    const waterError =
      initial.waterT + last.totals.waterInT - last.totals.overflowWaterT - last.totals.sumpOverflowWaterT - inv.waterT;
    maxSolidsError = Math.max(maxSolidsError, Math.abs(solidsError));
    maxWaterError = Math.max(maxWaterError, Math.abs(waterError));
    const values = [inv.solidsT, inv.waterT, last.devices.BM.powerKw, last.devices.PU.flowM3h, last.devices.CY.p80Um];
    if (values.some((v) => !Number.isFinite(v))) nonFinite++;
    if (inv.solidsT < -1e-9 || inv.waterT < -1e-9) negative++;
  }
  const final = sim.getInventory();
  results.push({
    id: scenario.id,
    ticks: scenario.ticks,
    initialInventory: initial,
    finalInventory: final,
    totals: last.totals,
    maxSolidsErrorT: maxSolidsError,
    maxWaterErrorT: maxWaterError,
    solidsToleranceT: Math.max(1e-6, 1e-8 * last.totals.solidsInT),
    waterToleranceT: Math.max(1e-6, 1e-8 * last.totals.waterInT),
    nonFiniteTicks: nonFinite,
    negativeTicks: negative,
    alerts: last.alerts.length,
    status: last.status,
  });
}

const allPass = results.every(
  (r) =>
    r.maxSolidsErrorT <= r.solidsToleranceT &&
    r.maxWaterErrorT <= r.waterToleranceT &&
    r.nonFiniteTicks === 0 &&
    r.negativeTicks === 0,
);
fs.writeFileSync(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), allPass, results }, null, 2));
console.log(JSON.stringify({ allPass, scenarios: results.map((r) => ({ id: r.id, solids: r.maxSolidsErrorT, water: r.maxWaterErrorT })) }, null, 2));
process.exit(allPass ? 0 : 1);
