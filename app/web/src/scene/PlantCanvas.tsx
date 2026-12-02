import { Suspense, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, OrbitControls, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import type { DeviceId, DeviceStatus, Snapshot } from '@mdt/sim';
import {
  CAMERA_HOME,
  DEVICES,
  EDGES,
  OUTLET,
  WATER_HEADERS,
  type DeviceEntry,
} from '../data/deviceRegistry.ts';

const STATUS_COLOR: Record<DeviceStatus, string> = {
  running: '#4FB58A',
  warning: '#E6AD51',
  error: '#E36C68',
  offline: '#6D7C8D',
};

const STREAM_COLOR: Record<string, string> = {
  feed: '#9DB2C6',
  slurry: '#6E93AE',
  return: '#C08A4A',
  overflow: '#67B8E8',
  water: '#58A6C9',
};

const RING_RADIUS: Record<DeviceId, number> = {
  'BN-01': 3.4,
  'FD-01': 4.6,
  'BM-01': 6.2,
  'SU-01': 3.4,
  'PU-01': 2.8,
  'CY-01': 3.8,
};

const HOME_ANGLES = { azimuth: 0.68, elevation: 0.34 };

function tint(group: THREE.Object3D, status: DeviceStatus) {
  const color = status === 'error' ? 0x7a1f1f : status === 'warning' ? 0x5c3f10 : 0x000000;
  group.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      const standard = material as THREE.MeshStandardMaterial;
      if (standard.emissive) {
        standard.emissive.setHex(color);
        standard.emissiveIntensity = status === 'running' ? 0 : 0.35;
      }
    }
  });
}

function DeviceShell({
  entry,
  status,
  selected,
  onSelect,
  children,
}: {
  entry: DeviceEntry;
  status: DeviceStatus;
  selected: boolean;
  onSelect: (id: DeviceId) => void;
  children: ReactNode;
}) {
  const radius = RING_RADIUS[entry.id];
  const ports = Object.values(entry.ports);
  return (
    <group
      name={entry.id}
      position={entry.position}
      rotation={[0, entry.rotationY, 0]}
      onClick={(event) => {
        event.stopPropagation();
        onSelect(entry.id);
      }}
    >
      {children}
      {ports.map(([x, y, z], index) => (
        <mesh key={index} position={[x, y, z]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.2, 0.2, 0.08, 12]} />
          <meshStandardMaterial color="#C9B458" metalness={0.6} roughness={0.4} />
        </mesh>
      ))}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <ringGeometry args={[radius, radius + 0.14, 64]} />
        <meshBasicMaterial color={STATUS_COLOR[status]} transparent opacity={0.5} />
      </mesh>
      {selected && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.035, 0]}>
          <ringGeometry args={[radius + 0.2, radius + 0.3, 64]} />
          <meshBasicMaterial color="#67B8E8" />
        </mesh>
      )}
      <Html center position={entry.labelOffset} style={{ pointerEvents: 'none' }}>
        <div className={`scene-label${status === 'running' ? '' : ' warn'}`}>
          {entry.id} · {entry.name}
        </div>
      </Html>
    </group>
  );
}

function AssetDevice({
  entry,
  status,
  selected,
  onSelect,
}: {
  entry: DeviceEntry;
  status: DeviceStatus;
  selected: boolean;
  onSelect: (id: DeviceId) => void;
}) {
  if (entry.model.type !== 'glb') throw new Error('AssetDevice requires a glb entry');
  const { scene } = useGLTF(`/models/${entry.model.file}`);
  const model = useMemo(() => {
    const root = scene.clone(true);
    root.scale.setScalar(entry.model.type === 'glb' ? entry.model.scale : 1);
    const box = new THREE.Box3().setFromObject(root);
    root.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
    root.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map((m) => m.clone()) : mesh.material.clone();
    });
    return root;
  }, [scene, entry]);

  useEffect(() => {
    tint(model, status);
  }, [model, status]);

  return (
    <DeviceShell entry={entry} status={status} selected={selected} onSelect={onSelect}>
      <primitive object={model} />
    </DeviceShell>
  );
}

function ProceduralHopper() {
  return (
    <group>
      <mesh position={[0, 5.4, 0]} castShadow>
        <cylinderGeometry args={[2.4, 0.55, 3.2, 24, 1, true]} />
        <meshStandardMaterial color="#6B7A87" metalness={0.35} roughness={0.6} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 7.05, 0]}>
        <cylinderGeometry args={[2.45, 2.45, 0.2, 24]} />
        <meshStandardMaterial color="#4A5866" metalness={0.45} roughness={0.5} />
      </mesh>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[Math.cos((i * Math.PI) / 2) * 1.6, 2.5, Math.sin((i * Math.PI) / 2) * 1.6]} castShadow>
          <boxGeometry args={[0.18, 5.0, 0.18]} />
          <meshStandardMaterial color="#46525E" metalness={0.5} roughness={0.5} />
        </mesh>
      ))}
      <mesh position={[0, 4.85, 0]}>
        <boxGeometry args={[3.3, 0.16, 3.3]} />
        <meshStandardMaterial color="#2E3A46" />
      </mesh>
      <mesh position={[0, 3.95, 0]}>
        <cylinderGeometry args={[0.55, 0.55, 0.5, 16]} />
        <meshStandardMaterial color="#8B949C" metalness={0.6} roughness={0.4} />
      </mesh>
    </group>
  );
}

function ProceduralSump({ levelPct }: { levelPct: number }) {
  const height = 2.2;
  const level = Math.max(0.02, (height * levelPct) / 100);
  return (
    <group>
      <mesh position={[0, height / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[2.6, 2.6, height, 40, 1, true]} />
        <meshStandardMaterial color="#556575" metalness={0.3} roughness={0.6} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[2.6, 40]} />
        <meshStandardMaterial color="#1B2732" />
      </mesh>
      <mesh position={[0, level / 2 + 0.05, 0]}>
        <cylinderGeometry args={[2.45, 2.45, level, 40]} />
        <meshStandardMaterial color="#2F6F8F" metalness={0.1} roughness={0.35} transparent opacity={0.85} />
      </mesh>
      <mesh position={[0, height + 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.3, 2.65, 40]} />
        <meshStandardMaterial color="#8A9AA8" side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, height + 0.6, -1.8]}>
        <cylinderGeometry args={[0.22, 0.22, 1.2, 12]} />
        <meshStandardMaterial color="#7D8C99" metalness={0.6} roughness={0.4} />
      </mesh>
    </group>
  );
}

function ProceduralPump() {
  return (
    <group>
      <mesh position={[0, 0.18, 0]} receiveShadow castShadow>
        <boxGeometry args={[3.2, 0.36, 1.9]} />
        <meshStandardMaterial color="#3E4B57" metalness={0.5} roughness={0.5} />
      </mesh>
      <mesh position={[-0.5, 1.0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.85, 0.85, 1.1, 28]} />
        <meshStandardMaterial color="#63757F" metalness={0.55} roughness={0.4} />
      </mesh>
      <mesh position={[-0.5, 1.0, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.5, 0.5, 1.15, 20]} />
        <meshStandardMaterial color="#4C5C68" metalness={0.55} roughness={0.4} />
      </mesh>
      <mesh position={[0.75, 0.95, 0]} castShadow>
        <boxGeometry args={[1.2, 0.95, 1.0]} />
        <meshStandardMaterial color="#2F5F7A" metalness={0.3} roughness={0.55} />
      </mesh>
      <mesh position={[1.5, 1.5, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.2, 0.2, 2.4, 16]} />
        <meshStandardMaterial color="#7D8C99" metalness={0.7} roughness={0.35} />
      </mesh>
    </group>
  );
}

/** Self-built single-machine ball mill: no embedded platform/sump/pump, clean ports. */
function ProceduralMill({ spin }: { spin: boolean }) {
  const shell = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (spin && shell.current) shell.current.rotation.x += delta * 0.55;
  });
  const rings = [-3.0, -1.2, 1.2, 3.0];
  return (
    <group>
      {[-3.2, 3.2].map((x) => (
        <group key={x}>
          <mesh position={[x, 0.7, 0]} receiveShadow castShadow>
            <boxGeometry args={[2.2, 1.4, 3.2]} />
            <meshStandardMaterial color="#3E4348" roughness={0.92} />
          </mesh>
          <mesh position={[x, 1.75, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.85, 0.85, 1.3, 18]} />
            <meshStandardMaterial color="#5A6874" metalness={0.55} roughness={0.45} />
          </mesh>
        </group>
      ))}
      <group ref={shell} position={[0, 2.9, 0]}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
          <cylinderGeometry args={[2.05, 2.05, 7.6, 40]} />
          <meshStandardMaterial color="#8A9AA6" metalness={0.35} roughness={0.5} />
        </mesh>
        {rings.map((x) => (
          <mesh key={x} position={[x, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[2.12, 2.12, 0.12, 40]} />
            <meshStandardMaterial color="#5E6C78" metalness={0.5} roughness={0.45} />
          </mesh>
        ))}
        <mesh position={[1.6, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[2.42, 2.42, 0.3, 44]} />
          <meshStandardMaterial color="#4A555F" metalness={0.6} roughness={0.4} />
        </mesh>
        {[-3.85, 3.85].map((x) => (
          <mesh key={x} position={[x, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[1.75, 2.05, 0.3, 32]} />
            <meshStandardMaterial color="#74838F" metalness={0.4} roughness={0.5} />
          </mesh>
        ))}
        {[-1.8, 0.2, 2.2].map((x) => (
          <mesh key={x} position={[x, 1.95, 0.4]}>
            <boxGeometry args={[0.7, 0.15, 0.6]} />
            <meshStandardMaterial color="#6C7A86" metalness={0.5} roughness={0.45} />
          </mesh>
        ))}
      </group>
      {[-3.85, 3.85].map((x) => (
        <mesh key={x} position={[x, 2.9, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.55, 0.55, 0.9, 20]} />
          <meshStandardMaterial color="#9AA6AE" metalness={0.7} roughness={0.3} />
        </mesh>
      ))}
      <mesh position={[-4.55, 3.75, 0.9]} rotation={[0, 0, 0.55]} castShadow>
        <boxGeometry args={[1.0, 1.7, 0.9]} />
        <meshStandardMaterial color="#6E7C88" metalness={0.4} roughness={0.5} />
      </mesh>
      <mesh position={[-4.75, 4.35, 0.9]}>
        <boxGeometry args={[0.8, 0.5, 1.1]} />
        <meshStandardMaterial color="#4F5C68" metalness={0.5} roughness={0.5} />
      </mesh>
      <mesh position={[4.55, 2.5, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[1.15, 1.15, 1.5, 24]} />
        <meshStandardMaterial color="#7C8A94" metalness={0.5} roughness={0.45} />
      </mesh>
      <mesh position={[4.9, 1.7, 0]} rotation={[0, 0, -0.6]}>
        <boxGeometry args={[0.9, 1.2, 0.8]} />
        <meshStandardMaterial color="#5E6B76" metalness={0.4} roughness={0.5} />
      </mesh>
      <mesh position={[1.6, 2.9, -2.45]} castShadow>
        <boxGeometry args={[2.2, 2.4, 1.5]} />
        <meshStandardMaterial color="#59636D" metalness={0.45} roughness={0.55} transparent opacity={0.9} />
      </mesh>
      <mesh position={[1.6, 2.9, -3.5]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.35, 0.35, 1.4, 16]} />
        <meshStandardMaterial color="#A6B0B7" metalness={0.7} roughness={0.3} />
      </mesh>
      <mesh position={[1.6, 1.45, -3.9]} castShadow>
        <boxGeometry args={[1.3, 1.1, 1.0]} />
        <meshStandardMaterial color="#3C4E5C" metalness={0.35} roughness={0.55} />
      </mesh>
      <mesh position={[1.6, 1.45, -5.0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.55, 0.55, 1.3, 20]} />
        <meshStandardMaterial color="#2F5F7A" metalness={0.3} roughness={0.55} />
      </mesh>
      <mesh position={[0, 2.35, 2.75]} receiveShadow>
        <boxGeometry args={[8.2, 0.12, 1.1]} />
        <meshStandardMaterial color="#46545F" metalness={0.4} roughness={0.6} />
      </mesh>
      {[-3.8, -1.3, 1.3, 3.8].map((x) => (
        <mesh key={x} position={[x, 3.05, 3.25]}>
          <boxGeometry args={[0.06, 1.4, 0.06]} />
          <meshStandardMaterial color="#C9B458" />
        </mesh>
      ))}
      <mesh position={[0, 3.72, 3.25]}>
        <boxGeometry args={[8.0, 0.06, 0.06]} />
        <meshStandardMaterial color="#C9B458" />
      </mesh>
      <mesh position={[0, 0.12, 0]} receiveShadow>
        <boxGeometry args={[11.5, 0.24, 5.6]} />
        <meshStandardMaterial color="#343A40" roughness={0.95} />
      </mesh>
    </group>
  );
}

function ProceduralDevice({
  entry,
  status,
  selected,
  onSelect,
  levelPct,
}: {
  entry: DeviceEntry;
  status: DeviceStatus;
  selected: boolean;
  onSelect: (id: DeviceId) => void;
  levelPct: number;
}) {
  if (entry.model.type !== 'procedural') throw new Error('ProceduralDevice requires a procedural entry');
  const component = entry.model.component;
  return (
    <DeviceShell entry={entry} status={status} selected={selected} onSelect={onSelect}>
      {component === 'hopper' && <ProceduralHopper />}
      {component === 'sump' && <ProceduralSump levelPct={levelPct} />}
      {component === 'pump' && <ProceduralPump />}
      {component === 'mill' && <ProceduralMill spin={status !== 'error'} />}
    </DeviceShell>
  );
}

function FlowDots({ curve, color, active, speed }: { curve: THREE.CatmullRomCurve3; color: string; active: boolean; speed: number }) {
  const refs = useRef<THREE.Mesh[]>([]);
  useFrame(({ clock }) => {
    if (!active) return;
    refs.current.forEach((mesh, index) => {
      if (!mesh) return;
      const t = ((clock.elapsedTime * speed + index * 0.33) % 1 + 1) % 1;
      mesh.position.copy(curve.getPointAt(t));
    });
  });
  if (!active) return null;
  return (
    <>
      {[0, 1, 2].map((i) => (
        <mesh key={i} ref={(el) => { if (el) refs.current[i] = el; }}>
          <sphereGeometry args={[0.12, 8, 8]} />
          <meshBasicMaterial color={color} />
        </mesh>
      ))}
    </>
  );
}

function ProcessPipe({
  edge,
  flow,
  showFlows,
}: {
  edge: (typeof EDGES)[number];
  flow: { solidsTph: number; m3h: number } | undefined;
  showFlows: boolean;
}) {
  const curve = useMemo(
    () => new THREE.CatmullRomCurve3(edge.waypoints.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.25),
    [edge],
  );
  const geometry = useMemo(() => new THREE.TubeGeometry(curve, 96, edge.stream === 'water' ? 0.07 : 0.13, 12, false), [curve, edge.stream]);
  const color = STREAM_COLOR[edge.stream] ?? '#6E93AE';
  const active = showFlows && (flow?.m3h ?? 0) > 0.2;
  return (
    <group>
      <mesh geometry={geometry} castShadow>
        <meshStandardMaterial color={color} metalness={0.55} roughness={0.45} transparent opacity={edge.stream === 'water' ? 0.9 : 1} />
      </mesh>
      <FlowDots curve={curve} color={color} active={active} speed={0.12 + Math.min(0.25, (flow?.m3h ?? 0) / 800)} />
    </group>
  );
}

function WaterHeader({ header }: { header: (typeof WATER_HEADERS)[keyof typeof WATER_HEADERS] }) {
  const [x, , z] = header.position;
  const top = header.port[1];
  return (
    <group name={header.id} position={[x, 0, z]}>
      <mesh position={[0, top / 2, 0]} castShadow>
        <cylinderGeometry args={[0.11, 0.11, top, 12]} />
        <meshStandardMaterial color="#58A6C9" metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh position={[0, top + 0.08, 0]}>
        <cylinderGeometry args={[0.24, 0.24, 0.14, 14]} />
        <meshStandardMaterial color="#7D8C99" metalness={0.7} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.9, 0]}>
        <boxGeometry args={[0.5, 0.4, 0.4]} />
        <meshStandardMaterial color="#3F6C86" metalness={0.4} roughness={0.5} />
      </mesh>
    </group>
  );
}

function Structures() {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[56, 34]} />
        <meshStandardMaterial color="#26323C" roughness={0.96} />
      </mesh>
      <gridHelper args={[56, 56, '#33465A', '#24323F']} position={[26, 0.012, 15]} />
      {/* Far-side walls only (camera looks from +X/+Z), so equipment is never blocked. */}
      <mesh position={[26, 4.5, 1]} receiveShadow>
        <boxGeometry args={[52, 9, 0.35]} />
        <meshStandardMaterial color="#2B3844" roughness={0.9} />
      </mesh>
      <mesh position={[0.4, 2.2, 15]} receiveShadow>
        <boxGeometry args={[0.35, 4.4, 28]} />
        <meshStandardMaterial color="#2B3844" roughness={0.9} />
      </mesh>
      {[4, 14, 24, 34, 44].map((x) => (
        <mesh key={x} position={[x, 4, 1.4]} castShadow>
          <boxGeometry args={[0.35, 8, 0.35]} />
          <meshStandardMaterial color="#354554" metalness={0.4} roughness={0.6} />
        </mesh>
      ))}
      <mesh position={[26, 7.6, 1.4]}>
        <boxGeometry args={[44, 0.3, 0.3]} />
        <meshStandardMaterial color="#354554" metalness={0.4} roughness={0.6} />
      </mesh>
      {/* Low foreground parapet keeps the section readable without blocking the view. */}
      <mesh position={[26, 0.45, 29]} receiveShadow>
        <boxGeometry args={[52, 0.9, 0.3]} />
        <meshStandardMaterial color="#2B3844" roughness={0.9} />
      </mesh>
      <mesh position={[22, 0.15, 15]} receiveShadow>
        <boxGeometry args={[12.2, 0.3, 6.4]} />
        <meshStandardMaterial color="#3B4249" roughness={0.92} />
      </mesh>
      <mesh position={[11, 0.75, 15]} receiveShadow>
        <boxGeometry args={[8.6, 1.5, 5.0]} />
        <meshStandardMaterial color="#363E46" roughness={0.92} />
      </mesh>
      <mesh position={[32, 0.1, 15]} receiveShadow>
        <boxGeometry args={[6.2, 0.2, 6.2]} />
        <meshStandardMaterial color="#3B4249" roughness={0.92} />
      </mesh>
      <mesh position={[34, 0.08, 7]} receiveShadow>
        <boxGeometry args={[4.2, 0.16, 3.2]} />
        <meshStandardMaterial color="#3B4249" roughness={0.92} />
      </mesh>
      <mesh position={[41, 3.6, 18]} receiveShadow castShadow>
        <boxGeometry args={[8.4, 0.25, 6.4]} />
        <meshStandardMaterial color="#3A4854" metalness={0.4} roughness={0.6} />
      </mesh>
      {[[37.2, 15.2], [44.8, 15.2], [37.2, 20.8], [44.8, 20.8]].map(([x, z]) => (
        <mesh key={`pl-${x}-${z}`} position={[x, 1.8, z]} castShadow>
          <boxGeometry args={[0.3, 3.6, 0.3]} />
          <meshStandardMaterial color="#3A4A5A" metalness={0.45} roughness={0.55} />
        </mesh>
      ))}
      {[15.2, 20.8].map((z) => (
        <mesh key={`rail-${z}`} position={[41, 4.75, z]}>
          <boxGeometry args={[8.4, 0.07, 0.07]} />
          <meshStandardMaterial color="#C9B458" />
        </mesh>
      ))}
      {[37.2, 44.8].map((x) => (
        <mesh key={`railx-${x}`} position={[x, 4.75, 18]}>
          <boxGeometry args={[0.07, 0.07, 6.4]} />
          <meshStandardMaterial color="#C9B458" />
        </mesh>
      ))}
      {Array.from({ length: 9 }).map((_, i) => (
        <mesh key={`stair-${i}`} position={[45.6, 0.2 + i * 0.4, 21.2 - i * 0.32]} castShadow>
          <boxGeometry args={[1.1, 0.08, 0.42]} />
          <meshStandardMaterial color="#465767" />
        </mesh>
      ))}
      {Array.from({ length: 5 }).map((_, i) => (
        <mesh key={`fstair-${i}`} position={[15.4, 0.14 + i * 0.3, 18.0 - i * 0.4]} castShadow>
          <boxGeometry args={[1.0, 0.08, 0.4]} />
          <meshStandardMaterial color="#465767" />
        </mesh>
      ))}
      {[11.8, 18.4].map((z) => (
        <mesh key={`line-${z}`} rotation={[-Math.PI / 2, 0, 0]} position={[26, 0.02, z]}>
          <planeGeometry args={[46, 0.1]} />
          <meshBasicMaterial color="#C9B458" transparent opacity={0.35} />
        </mesh>
      ))}
      {/* pipe supports for the return launder and the pump riser */}
      {[26, 33, 40].map((x) => (
        <group key={`sup-${x}`}>
          <mesh position={[x, 1.45, 20.2]} castShadow>
            <boxGeometry args={[0.18, 2.9, 0.18]} />
            <meshStandardMaterial color="#3E4C59" metalness={0.5} roughness={0.5} />
          </mesh>
          <mesh position={[x, 2.9, 20.2]}>
            <boxGeometry args={[0.5, 0.12, 0.5]} />
            <meshStandardMaterial color="#3E4C59" metalness={0.5} roughness={0.5} />
          </mesh>
        </group>
      ))}
      <group position={[38.8, 0, 12.5]}>
        <mesh position={[-0.8, 4, 0]} castShadow>
          <boxGeometry args={[0.16, 8, 0.16]} />
          <meshStandardMaterial color="#3E4C59" metalness={0.5} roughness={0.5} />
        </mesh>
        <mesh position={[0.8, 4, 0]} castShadow>
          <boxGeometry args={[0.16, 8, 0.16]} />
          <meshStandardMaterial color="#3E4C59" metalness={0.5} roughness={0.5} />
        </mesh>
        <mesh position={[0, 7.6, 0]}>
          <boxGeometry args={[1.9, 0.14, 0.3]} />
          <meshStandardMaterial color="#3E4C59" metalness={0.5} roughness={0.5} />
        </mesh>
      </group>
      <group name="OUTLET" position={OUTLET.position}>
        <mesh position={[0, 2.4, 0]}>
          <boxGeometry args={[0.2, 4.8, 4.8]} />
          <meshStandardMaterial color="#26394C" transparent opacity={0.6} />
        </mesh>
      </group>
    </group>
  );
}

function fitDistance(box: THREE.Box3, target: THREE.Vector3, direction: THREE.Vector3, fov: number, aspect: number) {
  const cam = new THREE.PerspectiveCamera(fov, aspect, 0.5, 600);
  const corners = [
    new THREE.Vector3(box.min.x, box.min.y, box.min.z),
    new THREE.Vector3(box.min.x, box.min.y, box.max.z),
    new THREE.Vector3(box.min.x, box.max.y, box.min.z),
    new THREE.Vector3(box.min.x, box.max.y, box.max.z),
    new THREE.Vector3(box.max.x, box.min.y, box.min.z),
    new THREE.Vector3(box.max.x, box.min.y, box.max.z),
    new THREE.Vector3(box.max.x, box.max.y, box.min.z),
    new THREE.Vector3(box.max.x, box.max.y, box.max.z),
  ];
  for (let distance = 12; distance <= 220; distance += 1.5) {
    cam.position.copy(target).addScaledVector(direction, distance);
    cam.lookAt(target);
    cam.updateMatrixWorld();
    cam.updateProjectionMatrix();
    const fits = corners.every((corner) => {
      const p = corner.clone().project(cam);
      return Math.abs(p.x) <= 0.9 && p.y <= 0.89 && p.y >= -0.91 && p.z < 1;
    });
    if (fits) return distance;
  }
  return 240;
}

function sceneBounds(scene: THREE.Scene) {
  const box = new THREE.Box3();
  let any = false;
  for (const id of [...Object.keys(DEVICES), 'OUTLET', WATER_HEADERS.mill.id, WATER_HEADERS.sump.id]) {
    const object = scene.getObjectByName(id);
    if (!object) continue;
    box.union(new THREE.Box3().setFromObject(object));
    any = true;
  }
  if (!any) box.setFromCenterAndSize(new THREE.Vector3(26, 3, 15), new THREE.Vector3(50, 8, 26));
  return box;
}

function cameraDirection(angles: { azimuth: number; elevation: number }) {
  return new THREE.Vector3(
    Math.sin(angles.azimuth) * Math.cos(angles.elevation),
    Math.sin(angles.elevation),
    Math.cos(angles.azimuth) * Math.cos(angles.elevation),
  ).normalize();
}

function CameraRig({ selectedId }: { selectedId: DeviceId | null }) {
  const { camera, controls, scene, size } = useThree() as unknown as {
    camera: THREE.PerspectiveCamera;
    controls: { target: THREE.Vector3; update: () => void; addEventListener: (t: string, f: () => void) => void; removeEventListener: (t: string, f: () => void) => void } | null;
    scene: THREE.Scene;
    size: { width: number; height: number };
  };
  const desiredPos = useRef(new THREE.Vector3(...CAMERA_HOME.position));
  const desiredTarget = useRef(new THREE.Vector3(...CAMERA_HOME.target));
  const moving = useRef(true);
  const userMoved = useRef(false);
  const firstFit = useRef(true);

  useEffect(() => {
    if (!controls) return;
    const onStart = () => {
      userMoved.current = true;
    };
    controls.addEventListener('start', onStart);
    return () => controls.removeEventListener('start', onStart);
  }, [controls]);

  useEffect(() => {
    const aspect = Math.max(0.5, size.width / Math.max(1, size.height));
    const fov = 38;
    if (selectedId) {
      const entry = DEVICES[selectedId];
      const [ox, oy, oz] = entry.camera.offset;
      desiredTarget.current.set(entry.position[0], entry.position[1] + entry.camera.targetY, entry.position[2]);
      desiredPos.current.set(entry.position[0] + ox, entry.position[1] + oy, entry.position[2] + oz);
    } else {
      if (userMoved.current && moving.current === false) return;
      const box = sceneBounds(scene);
      const center = box.getCenter(new THREE.Vector3());
      const direction = cameraDirection(HOME_ANGLES);
      const distance = fitDistance(box, center, direction, fov, aspect) * 0.97;
      desiredTarget.current.set(center.x, 2.2, center.z);
      desiredPos.current.copy(desiredTarget.current).addScaledVector(direction, distance);
      userMoved.current = false;
      (window as unknown as Record<string, unknown>).__mdtHome = {
        position: desiredPos.current.toArray(),
        target: desiredTarget.current.toArray(),
      };
    }
    if (firstFit.current && !selectedId) {
      // The first overview pose is a fit, not a flight; snap so tests/users start stable.
      camera.position.copy(desiredPos.current);
      if (controls) {
        controls.target.copy(desiredTarget.current);
        controls.update();
      }
      firstFit.current = false;
      moving.current = false;
      return;
    }
    moving.current = true;
  }, [selectedId, scene, size.width, size.height]);

  useFrame((_, delta) => {
    if (!moving.current) return;
    const k = Math.min(1, delta * 3);
    camera.position.lerp(desiredPos.current, k);
    if (controls) {
      controls.target.lerp(desiredTarget.current, k);
      controls.update();
    }
    const targetDone = !controls || controls.target.distanceTo(desiredTarget.current) < 0.05;
    if (camera.position.distanceTo(desiredPos.current) < 0.05 && targetDone) moving.current = false;
  });
  return null;
}

function TestHooks({ onAdvance }: { onAdvance: (ticks: number) => void }) {
  const { camera, scene, controls, size } = useThree();
  useEffect(() => {
    const w = window as unknown as Record<string, unknown>;
    w.__mdtCamera = () => ({
      position: camera.position.toArray(),
      target: (controls as unknown as { target?: THREE.Vector3 } | null)?.target?.toArray() ?? [0, 0, 0],
    });
    w.__mdtProject = (id: string) => {
      const object = scene.getObjectByName(id);
      if (!object) return null;
      const box = new THREE.Box3().setFromObject(object);
      const point = new THREE.Vector3((box.min.x + box.max.x) / 2, box.min.y + (box.max.y - box.min.y) * 0.45, (box.min.z + box.max.z) / 2);
      point.project(camera);
      return { x: ((point.x + 1) / 2) * size.width, y: ((1 - point.y) / 2) * size.height };
    };
    w.__mdtProjectBox = (id: string) => {
      const object = scene.getObjectByName(id);
      if (!object) return null;
      const box = new THREE.Box3().setFromObject(object);
      const points: { x: number; y: number }[] = [];
      for (const x of [box.min.x, box.max.x])
        for (const y of [box.min.y, box.max.y])
          for (const z of [box.min.z, box.max.z]) {
            const p = new THREE.Vector3(x, y, z).project(camera);
            points.push({ x: ((p.x + 1) / 2) * size.width, y: ((1 - p.y) / 2) * size.height });
          }
      return { points, width: size.width, height: size.height };
    };
    w.__mdtAdvance = onAdvance;
    w.__mdtObjectBox = (id: string) => {
      const object = scene.getObjectByName(id);
      if (!object) return null;
      const box = new THREE.Box3().setFromObject(object);
      return {
        min: box.min.toArray(),
        max: box.max.toArray(),
        size: box.getSize(new THREE.Vector3()).toArray(),
        center: box.getCenter(new THREE.Vector3()).toArray(),
      };
    };
    w.__mdtSceneReady = true;
    return () => {
      delete w.__mdtCamera;
      delete w.__mdtProject;
      delete w.__mdtProjectBox;
      delete w.__mdtAdvance;
      delete w.__mdtObjectBox;
      w.__mdtSceneReady = false;
    };
  }, [camera, scene, controls, size, onAdvance]);
  return null;
}

function PerfProbe() {
  const frames = useRef<number[]>([]);
  const last = useRef(performance.now());
  const info = useThree((s) => s.gl);
  useFrame(() => {
    const now = performance.now();
    frames.current.push(now - last.current);
    if (frames.current.length > 180) frames.current.shift();
    last.current = now;
    const sorted = [...frames.current].sort((a, b) => a - b);
    const p = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] ?? 0;
    (window as unknown as Record<string, unknown>).__mdtStats = () => ({
      samples: frames.current.length,
      fps: frames.current.length ? Math.round(1000 / (frames.current.reduce((a, b) => a + b, 0) / frames.current.length)) : 0,
      frameP50: Math.round(p(0.5) * 10) / 10,
      frameP95: Math.round(p(0.95) * 10) / 10,
      calls: info.info.render.calls,
      triangles: info.info.render.triangles,
      dpr: info.getPixelRatio(),
      renderer: (() => {
        const gl = info.getContext();
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      })(),
    });
  });
  return null;
}

export interface PlantCanvasProps {
  snapshot: Snapshot;
  selectedId: DeviceId | null;
  active: boolean;
  showFlows: boolean;
  onSelect: (id: DeviceId | null) => void;
  onAdvance: (ticks: number) => void;
}

export function PlantCanvas({ snapshot, selectedId, active, showFlows, onSelect, onAdvance }: PlantCanvasProps) {
  const pointerDown = useRef<{ x: number; y: number } | null>(null);
  const byId = snapshot.status.byId;
  const flowById = useMemo(() => new Map(snapshot.edges.map((e) => [e.id, e])), [snapshot.edges]);
  return (
    <Canvas
      shadows
      frameloop={active ? 'always' : 'never'}
      dpr={[1, 1.5]}
      camera={{ position: CAMERA_HOME.position, fov: 38, near: 0.5, far: 500 }}
      gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.25 }}
      onPointerDown={(event) => {
        pointerDown.current = { x: event.clientX, y: event.clientY };
      }}
      onPointerMissed={(event) => {
        const down = pointerDown.current;
        if (down && Math.hypot(event.clientX - down.x, event.clientY - down.y) > 6) return;
        onSelect(null);
      }}
    >
      <color attach="background" args={['#0C141D']} />
      <fog attach="fog" args={['#0C141D', 95, 220]} />
      <hemisphereLight args={['#D5E2EE', '#202A34', 1.35]} />
      <ambientLight intensity={0.35} />
      <directionalLight
        position={[34, 44, 26]}
        intensity={2.6}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-40}
        shadow-camera-right={40}
        shadow-camera-top={30}
        shadow-camera-bottom={-30}
        shadow-bias={-0.0004}
      />
      <directionalLight position={[-24, 18, -14]} intensity={0.45} color="#9FB6CE" />
      <directionalLight position={[12, 18, 42]} intensity={0.9} color="#CFE0EE" />

      <Structures />
      <Suspense fallback={null}>
        {(Object.keys(DEVICES) as DeviceId[]).map((id) => {
          const entry = DEVICES[id];
          if (entry.model.type === 'glb') {
            return <AssetDevice key={id} entry={entry} status={byId[id]} selected={selectedId === id} onSelect={onSelect} />;
          }
          return (
            <ProceduralDevice
              key={id}
              entry={entry}
              status={byId[id]}
              selected={selectedId === id}
              onSelect={onSelect}
              levelPct={snapshot.devices.SU.levelPct}
            />
          );
        })}
      </Suspense>

      <WaterHeader header={WATER_HEADERS.mill} />
      <WaterHeader header={WATER_HEADERS.sump} />

      {EDGES.map((edge) => (
        <ProcessPipe key={edge.id} edge={edge} flow={flowById.get(edge.id)} showFlows={showFlows} />
      ))}

      <Html center position={[OUTLET.position[0] - 2.5, 6.2, OUTLET.position[2]]} style={{ pointerEvents: 'none' }}>
        <div className="scene-label">溢流 → 下游（未建模）</div>
      </Html>
      <Html center position={[DEVICES['BN-01'].position[0], 8.2, DEVICES['BN-01'].position[2]]} style={{ pointerEvents: 'none' }}>
        <div className="scene-label">BN-01 · 给料仓</div>
      </Html>

      <OrbitControls
        makeDefault
        target={CAMERA_HOME.target}
        enableDamping
        dampingFactor={0.08}
        minDistance={6}
        maxDistance={140}
        maxPolarAngle={Math.PI * 0.49}
        enablePan
        panSpeed={0.8}
      />
      <CameraRig selectedId={selectedId} />
      <PerfProbe />
      <TestHooks onAdvance={onAdvance} />
    </Canvas>
  );
}

for (const entry of Object.values(DEVICES)) {
  if (entry.model.type === 'glb') useGLTF.preload(`/models/${entry.model.file}`);
}
