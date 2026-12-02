// Static topology + rendered-curve evidence for Task 007.
import fs from 'node:fs';
import path from 'node:path';
import { DEVICES, EDGES, OUTLET, WATER_HEADERS, portWorld } from '../../web/src/data/deviceRegistry.ts';
import { auditTopology } from '../../web/src/data/topologyAudit.ts';

const out = path.resolve(import.meta.dirname, '../task-007/topology.json');
const devices = Object.values(DEVICES).map((d) => ({
  id: d.id,
  name: d.name,
  model: d.model.type === 'glb' ? d.model.file : `procedural:${d.model.component}`,
  position: d.position,
  scale: d.model.type === 'glb' ? d.model.scale : 1,
  ports: Object.fromEntries(Object.keys(d.ports).map((p) => [p, portWorld(d.id, p)])),
}));
const edges = EDGES.map((e) => ({
  id: e.id,
  from: e.from,
  to: e.to,
  fromWorld: e.fromWorld ?? null,
  stream: e.stream,
  waypoints: e.waypoints,
  gravity: e.gravity ?? false,
}));
const audit = auditTopology();
const result = {
  at: new Date().toISOString(),
  devices,
  waterHeaders: WATER_HEADERS,
  outlet: OUTLET,
  edges,
  audit,
  maxFromErrorM: Math.max(...audit.map((a) => a.fromErrorM)),
  maxToErrorM: Math.max(...audit.map((a) => a.toErrorM)),
  gravityFailures: audit.filter((a) => a.gravityOk === false || a.curveGravityOk === false).map((a) => a.id),
};
fs.writeFileSync(out, JSON.stringify(result, null, 2));
console.log(
  JSON.stringify(
    {
      maxFromErrorM: result.maxFromErrorM,
      maxToErrorM: result.maxToErrorM,
      gravityFailures: result.gravityFailures,
      maxUpward: Math.max(...audit.map((a) => a.maxUpwardStepM ?? 0)),
    },
    null,
    2,
  ),
);
process.exit(result.maxFromErrorM <= 0.15 && result.maxToErrorM <= 0.15 && result.gravityFailures.length === 0 ? 0 : 1);
