import * as THREE from 'three';
import { EDGES, OUTLET, portWorld, type EdgeDef } from './deviceRegistry.ts';

export interface EdgeAudit {
  id: string;
  fromErrorM: number;
  toErrorM: number;
  gravityOk: boolean | null;
  curveGravityOk: boolean | null;
  maxUpwardStepM: number | null;
  netDropM: number | null;
  minY: number;
  maxY: number;
}

const dist = (a: [number, number, number], b: [number, number, number]) =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

function startPoint(edge: EdgeDef): [number, number, number] {
  if (edge.fromWorld) return edge.fromWorld;
  return portWorld(edge.from.device, edge.from.port);
}

function endPoint(edge: EdgeDef): [number, number, number] {
  if (edge.to.device === 'OUTLET') {
    return [OUTLET.position[0] + OUTLET.port[0], OUTLET.position[1] + OUTLET.port[1], OUTLET.position[2] + OUTLET.port[2]];
  }
  return portWorld(edge.to.device, edge.to.port);
}

/** The same Catmull-Rom curve the renderer builds, sampled for gravity checks. */
export function sampleEdgeCurve(edge: EdgeDef): [number, number, number][] {
  const curve = new THREE.CatmullRomCurve3(edge.waypoints.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.25);
  return curve.getPoints(64).map((v) => [v.x, v.y, v.z]);
}

/** Static topology checks consumed by tests and the in-app "资料与假设" panel. */
export function auditTopology(): EdgeAudit[] {
  return EDGES.map((edge) => {
    const first = edge.waypoints[0];
    const last = edge.waypoints[edge.waypoints.length - 1];
    const from = startPoint(edge);
    const to = endPoint(edge);
    const ys = edge.waypoints.map((p) => p[1]);
    const sampled = sampleEdgeCurve(edge);
    let maxUpward = 0;
    for (let i = 1; i < sampled.length; i++) maxUpward = Math.max(maxUpward, sampled[i][1] - sampled[i - 1][1]);
    const netDrop = sampled[0][1] - sampled[sampled.length - 1][1];
    return {
      id: edge.id,
      fromErrorM: dist(first, from),
      toErrorM: dist(last, to),
      gravityOk: edge.gravity ? ys.every((y, i) => i === 0 || y <= ys[i - 1] + 0.01) && last[1] < first[1] : null,
      curveGravityOk: edge.gravity ? maxUpward <= 0.005 && netDrop > 0.05 : null,
      maxUpwardStepM: edge.gravity ? +maxUpward.toFixed(4) : null,
      netDropM: edge.gravity ? +netDrop.toFixed(3) : null,
      minY: Math.min(...ys),
      maxY: Math.max(...ys),
    };
  });
}

if (typeof window !== 'undefined') {
  (window as unknown as { __mdtTopologyAudit?: () => EdgeAudit[] }).__mdtTopologyAudit = auditTopology;
}
