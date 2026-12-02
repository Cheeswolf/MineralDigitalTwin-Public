import { useMemo, type ReactNode } from 'react';
import type { DeviceId, DeviceStatus, Snapshot } from '@mdt/sim';
import { DEVICE_NAMES, DEVICE_ORDER } from '@mdt/sim';
import { useAppStore } from '../state/store';
import { DEVICES } from '../data/deviceRegistry.ts';
import { auditTopology } from '../data/topologyAudit.ts';
import { ASSET_MANIFEST, OTHER_ASSETS_NOTE } from '../data/assetManifest.ts';
import { deviceMetrics, trendFor, type TrendSpec } from '../data/metrics.ts';

const STATUS_TEXT: Record<DeviceStatus, string> = {
  running: '运行',
  warning: '预警',
  error: '报警',
  offline: '离线',
};

const STATUS_COLOR: Record<DeviceStatus, string> = {
  running: '#4FB58A',
  warning: '#E6AD51',
  error: '#E36C68',
  offline: '#6D7C8D',
};

const fmt = (value: number | null, digits = 1, suffix = '') =>
  value === null || Number.isNaN(value) ? '—' : `${value.toFixed(digits)}${suffix}`;

const clock = (seconds: number) => {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

export function TopBar() {
  const snapshot = useAppStore((s) => s.snapshot);
  const paused = useAppStore((s) => s.paused);
  const setInfoOpen = useAppStore((s) => s.setInfoOpen);
  return (
    <header className="topbar">
      <div className="brand">
        <h1>磨矿分级工段数字孪生</h1>
        <p>选矿厂闭路磨矿 · 概念演示工段 · V1.0</p>
      </div>
      <span className="badge-sim" data-testid="sim-badge">模拟数据 · 本地模拟</span>
      <span className="sim-clock" data-testid="sim-clock">
        模拟时间 {clock(snapshot.simSeconds)} {paused ? '· 已暂停' : '· 运行中'}
      </span>
      <button type="button" className="link-button" onClick={() => setInfoOpen(true)} data-testid="open-info">
        资料与假设
      </button>
    </header>
  );
}

export function KpiBar() {
  const s = useAppStore((x) => x.snapshot);
  const cards = [
    { id: 'feed', label: '新给矿', value: s.kpi.feedDryTph.toFixed(1), unit: 't/h 干固体' },
    { id: 'overflow', label: '溢流产出', value: s.kpi.overflowDryTph.toFixed(1), unit: 't/h 干固体' },
    { id: 'power', label: '磨机功率', value: s.kpi.millPowerKw.toFixed(0), unit: 'kW' },
    { id: 'p80', label: '溢流 P80', value: s.kpi.p80Um.toFixed(1), unit: 'μm' },
    {
      id: 'circ',
      label: '循环负荷',
      value: s.kpi.circulatingLoadPct === null ? '—' : s.kpi.circulatingLoadPct.toFixed(0),
      unit: s.kpi.circulatingLoadPct === null ? '无给矿' : '%',
    },
  ];
  return (
    <section className="kpi-bar" aria-label="工段生产概况">
      {cards.map((c) => (
        <div className="kpi" key={c.id} data-testid={`kpi-${c.id}`}>
          <span className="kpi__label">{c.label}</span>
          <span className="kpi__value">
            {c.value}
            <small>{c.unit}</small>
          </span>
        </div>
      ))}
      <div className="kpi kpi--status" data-testid="overall-status">
        <span className={`status-pill ${s.status.overall}`}>{STATUS_TEXT[s.status.overall]}</span>
        <span className="kpi__label">工段状态</span>
      </div>
    </section>
  );
}

export function DeviceList() {
  const s = useAppStore((x) => x.snapshot);
  const selected = useAppStore((x) => x.selectedId);
  const select = useAppStore((x) => x.select);
  return (
    <aside className="panel left" aria-label="设备">
      <h2 className="panel__title">设备 · {DEVICE_ORDER.length}</h2>
      {DEVICE_ORDER.map((id) => (
        <button
          type="button"
          key={id}
          data-testid={`device-row-${id}`}
          className={`device-row${selected === id ? ' active' : ''}`}
          aria-pressed={selected === id}
          onClick={() => select(selected === id ? null : id)}
        >
          <span className={`dot ${s.status.byId[id]}`} aria-hidden="true" />
          <span className="device-row__name">
            {DEVICE_NAMES[id]}
            <small>
              {id} · {DEVICES[id].kind}
            </small>
          </span>
          <span className={`device-row__status ${s.status.byId[id]}`}>{STATUS_TEXT[s.status.byId[id]]}</span>
        </button>
      ))}
      <div className="panel__foot">
        <p>状态由同一模拟快照计算；阈值与告警均为演示配置。</p>
      </div>
    </aside>
  );
}

export function StageToolbar() {
  const view = useAppStore((s) => s.view);
  const setView = useAppStore((s) => s.setView);
  const showFlows = useAppStore((s) => s.showFlows);
  const toggleFlows = useAppStore((s) => s.toggleFlows);
  const select = useAppStore((s) => s.select);
  return (
    <div className="stage-toolbar">
      <div className="segmented" role="group" aria-label="视图">
        <button type="button" className={view === '3d' ? 'active' : ''} onClick={() => setView('3d')} data-testid="view-3d">
          三维总览
        </button>
        <button type="button" className={view === 'diagram' ? 'active' : ''} onClick={() => setView('diagram')} data-testid="view-diagram">
          工艺图
        </button>
      </div>
      <button type="button" className={showFlows ? 'chip active' : 'chip'} onClick={toggleFlows} data-testid="toggle-flows">
        流向 {showFlows ? '开' : '关'}
      </button>
      <button type="button" className="chip" onClick={() => select(null)} data-testid="reset-view">
        返回总览
      </button>
    </div>
  );
}

function TrendChart({ history, spec }: { history: Snapshot[]; spec: TrendSpec }) {
  const points = useMemo(() => {
    const slice = history.slice(-180);
    const values = slice.map((s) => spec.value(s)).filter((v): v is number => v !== null && Number.isFinite(v));
    if (values.length < 2) return null;
    const rawMin = Math.min(...values);
    const rawMax = Math.max(...values);
    const pad = Math.max((rawMax - rawMin) * 0.12, Math.abs(rawMax) * 0.01, 0.1);
    const min = rawMin - pad;
    const max = rawMax + pad;
    const span = Math.max(1e-6, max - min);
    const width = 280;
    const height = 92;
    const coords = values.map((v, i) => {
      const x = (i / Math.max(1, values.length - 1)) * width;
      const y = height - ((v - min) / span) * (height - 14) - 7;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    const latest = values.at(-1)!;
    const firstTs = slice.find((s) => spec.value(s) !== null)?.simSeconds ?? 0;
    const lastTs = slice.at(-1)?.simSeconds ?? 0;
    return { coords: coords.join(' '), min: rawMin, max: rawMax, latest, count: values.length, firstTs, lastTs };
  }, [history, spec]);

  return (
    <figure className="trend" data-testid="trend-chart">
      <figcaption>
        <span>{spec.label} · 最近 3 分钟</span>
        <strong style={{ color: spec.color }}>
          {points ? points.latest.toFixed(1) : '—'} {spec.unit}
        </strong>
      </figcaption>
      {points ? (
        <svg viewBox="0 0 280 112" role="img" aria-label={`${spec.label}趋势`}>
          <line x1="0" y1="7" x2="280" y2="7" stroke="#243444" strokeWidth="1" strokeDasharray="3 4" />
          <line x1="0" y1="54" x2="280" y2="54" stroke="#243444" strokeWidth="1" strokeDasharray="3 4" />
          <line x1="0" y1="99" x2="280" y2="99" stroke="#2A3B4D" strokeWidth="1" />
          <polyline points={points.coords} fill="none" stroke={spec.color} strokeWidth="1.8" />
          <text x="2" y="10" fill="#8FA6BA" fontSize="9">
            {points.max.toFixed(1)}
          </text>
          <text x="2" y="96" fill="#8FA6BA" fontSize="9">
            {points.min.toFixed(1)}
          </text>
          <text x="2" y="110" fill="#6F869A" fontSize="8">
            t={Math.round(points.firstTs)}s
          </text>
          <text x="278" y="110" textAnchor="end" fill="#6F869A" fontSize="8">
            t={Math.round(points.lastTs)}s · {spec.unit}
          </text>
        </svg>
      ) : (
        <p className="muted">历史样本不足；暂停时仍保留已有趋势。</p>
      )}
      {spec.note ? <p className="trend__note">{spec.note}</p> : null}
    </figure>
  );
}

export function DetailPanel() {
  const s = useAppStore((x) => x.snapshot);
  const history = useAppStore((x) => x.history);
  const selected = useAppStore((x) => x.selectedId);
  const select = useAppStore((x) => x.select);
  if (!selected) return null;
  const spec = trendFor(selected);
  const metrics = deviceMetrics(selected, s);
  const alerts = s.alerts.filter((a) => a.deviceId === selected).slice(-5).reverse();
  return (
    <div className="details" data-testid="details-panel">
      <div className="details__head">
        <div>
          <span className="details__id">{selected}</span>
          <h2>{DEVICE_NAMES[selected]}</h2>
        </div>
        <button type="button" className="icon-button" aria-label="关闭详情" onClick={() => select(null)}>
          ✕
        </button>
      </div>
      <span className={`status-pill ${s.status.byId[selected]}`} data-testid="device-status">
        {STATUS_TEXT[s.status.byId[selected]]}
      </span>
      <p className="details__note">{DEVICES[selected].modeledNote}</p>
      <div className="metrics">
        {metrics.map((row) => (
          <div className="metric" key={row.label}>
            <b>
              {row.value}
              <small>{row.unit}</small>
            </b>
            <span>{row.label}</span>
            {row.note ? <em>{row.note}</em> : null}
          </div>
        ))}
      </div>
      {spec ? <TrendChart history={history} spec={spec} /> : <p className="muted">该设备没有可用的模拟趋势指标。</p>}
      <section className="details__alerts">
        <h3>设备告警</h3>
        {alerts.length === 0 ? <p className="muted">暂无告警。</p> : null}
        {alerts.map((a) => (
          <div key={a.id} className={`alert-row ${a.severity}`}>
            <span>{clock(a.ts)}</span>
            <p>{a.message}</p>
          </div>
        ))}
      </section>
    </div>
  );
}

export function Overview() {
  const s = useAppStore((x) => x.snapshot);
  const counts = DEVICE_ORDER.reduce<Record<string, number>>((acc, id) => {
    acc[s.status.byId[id]] = (acc[s.status.byId[id]] ?? 0) + 1;
    return acc;
  }, {});
  return (
    <div className="overview" data-testid="overview-panel">
      <h2>运行摘要</h2>
      <p>
        闭路磨矿分级：给料仓 → 板式给料机 → 球磨机 → 矿浆池 → 渣浆泵 → 水力旋流器组；底流返磨，溢流去下游边界。
      </p>
      <div className="count-row">
        <span className="status-pill running">运行 {counts.running ?? 0}</span>
        <span className="status-pill warning">预警 {counts.warning ?? 0}</span>
        <span className="status-pill error">报警 {counts.error ?? 0}</span>
      </div>
      <dl className="overview-kv">
        <dt>新给矿</dt>
        <dd>{fmt(s.kpi.feedDryTph)} t/h 干固体</dd>
        <dt>溢流产出</dt>
        <dd>{fmt(s.kpi.overflowDryTph)} t/h 干固体</dd>
        <dt>比能耗（磨机）</dt>
        <dd>{s.kpi.specificEnergyKwhPerT === null ? '—（零给矿）' : `${fmt(s.kpi.specificEnergyKwhPerT, 2)} kWh/t`}</dd>
        <dt>矿浆池液位</dt>
        <dd>{fmt(s.kpi.levelPct)} %（{fmt(s.devices.SU.volumeM3)} / {s.devices.SU.capacityM3} m³ 演示容量）</dd>
      </dl>
      <section>
        <h3>最近告警</h3>
        {s.alerts.length === 0 && <p className="muted">暂无告警。可在底部触发模拟故障。</p>}
        {[...s.alerts].slice(-3).reverse().map((a) => (
          <button key={a.id} type="button" className={`alert-row ${a.severity}`} onClick={() => useAppStore.getState().select(a.deviceId)}>
            <span>{clock(a.ts)}</span>
            <p>{a.message}</p>
          </button>
        ))}
      </section>
      <p className="sim-note">全部数值为模拟数据，不是真实工厂或设备实测；模型与阈值见“资料与假设”。</p>
    </div>
  );
}

const DIAGRAM = { width: 1000, height: 620 };

const DIAGRAM_POS: Record<DeviceId | 'OUTLET', [number, number]> = {
  'BN-01': [80, 260],
  'FD-01': [230, 260],
  'BM-01': [400, 260],
  'SU-01': [560, 260],
  'PU-01': [690, 420],
  'CY-01': [770, 260],
  OUTLET: [945, 260],
};

const WATER_POS = { mill: [400, 100] as [number, number], sump: [560, 100] as [number, number] };

const DIAGRAM_COLORS = {
  feed: '#8FA6BA',
  slurry: '#6E93AE',
  return: '#C08A4A',
  overflow: '#67B8E8',
  water: '#58A6C9',
} as const;

function boxEdge(id: DeviceId | 'OUTLET', side: 'left' | 'right' | 'top' | 'bottom'): [number, number] {
  const [x, y] = DIAGRAM_POS[id];
  if (side === 'left') return [x - 62, y];
  if (side === 'right') return [x + 62, y];
  if (side === 'top') return [x, y - 28];
  return [x, y + 28];
}

function edgeLabel(points: [number, number][]): [number, number] {
  let best = 0;
  let bestLength = -1;
  for (let i = 1; i < points.length; i++) {
    const length = Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    if (length > bestLength) {
      bestLength = length;
      best = i - 1;
    }
  }
  const [x1, y1] = points[best];
  const [x2, y2] = points[best + 1];
  return [(x1 + x2) / 2, (y1 + y2) / 2];
}

export function ProcessDiagram() {
  const s = useAppStore((x) => x.snapshot);
  const selected = useAppStore((x) => x.selectedId);
  const select = useAppStore((x) => x.select);
  const flowById = useMemo(() => new Map(s.edges.map((e) => [e.id, e])), [s.edges]);
  const rows: { id: string; points: [number, number][]; stream: keyof typeof DIAGRAM_COLORS; label: string; labelXY?: [number, number] }[] = [
    { id: 'bin-fd', points: [boxEdge('BN-01', 'right'), boxEdge('FD-01', 'left')], stream: 'feed', label: '' },
    { id: 'fd-bm', points: [boxEdge('FD-01', 'right'), boxEdge('BM-01', 'left')], stream: 'feed', label: '新给矿', labelXY: [315, 200] },
    { id: 'water-mill', points: [WATER_POS.mill, boxEdge('BM-01', 'top')], stream: 'water', label: '磨机补水', labelXY: [400, 168] },
    { id: 'mill-su', points: [boxEdge('BM-01', 'right'), boxEdge('SU-01', 'left')], stream: 'slurry', label: '磨机排矿', labelXY: [480, 200] },
    { id: 'water-sump', points: [WATER_POS.sump, boxEdge('SU-01', 'top')], stream: 'water', label: '池补水', labelXY: [560, 168] },
    {
      id: 'su-pu',
      points: [
        boxEdge('SU-01', 'bottom'),
        [DIAGRAM_POS['SU-01'][0], 350],
        [DIAGRAM_POS['PU-01'][0], 350],
        boxEdge('PU-01', 'top'),
      ],
      stream: 'slurry',
      label: '泵送矿浆',
      labelXY: [625, 326],
    },
    {
      id: 'pu-cy',
      points: [boxEdge('PU-01', 'right'), [830, 420], [830, 288], boxEdge('CY-01', 'bottom')],
      stream: 'slurry',
      label: '旋流器给料',
      labelXY: [884, 438],
    },
    {
      id: 'cy-bm',
      points: [
        boxEdge('CY-01', 'bottom'),
        [DIAGRAM_POS['CY-01'][0], 540],
        [DIAGRAM_POS['BM-01'][0], 540],
        boxEdge('BM-01', 'bottom'),
      ],
      stream: 'return',
      label: '底流返砂',
      labelXY: [600, 516],
    },
    { id: 'cy-out', points: [boxEdge('CY-01', 'right'), boxEdge('OUTLET', 'left')], stream: 'overflow', label: '溢流产出', labelXY: [886, 200] },
  ];

  const valueText = (id: string, stream: keyof typeof DIAGRAM_COLORS) => {
    const flow = flowById.get(id);
    if (!flow) return '';
    if (stream === 'water') return `${flow.waterTph.toFixed(0)} t/h 水`;
    if (stream === 'slurry') return `${flow.m3h.toFixed(0)} m³/h 矿浆`;
    return `${flow.solidsTph.toFixed(0)} t/h 干固体`;
  };

  return (
    <div className="diagram-wrap" data-testid="process-diagram">
      <svg viewBox={`0 0 ${DIAGRAM.width} ${DIAGRAM.height}`} role="img" aria-label="磨矿分级工艺流程图">
        <defs>
          {Object.entries(DIAGRAM_COLORS).map(([stream, color]) => (
            <marker key={stream} id={`arrow-${stream}`} markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto">
              <path d="M0,0 L9,4.5 L0,9 z" fill={color} />
            </marker>
          ))}
        </defs>

        {rows.map((item) => {
          const flow = flowById.get(item.id);
          const [lx, ly] = item.labelXY ?? edgeLabel(item.points);
          const value = valueText(item.id, item.stream);
          const width = Math.max(item.label.length * 12 + 8, value.length * 7 + 8, 66);
          return (
            <g key={item.id}>
              <polyline
                points={item.points.map((p) => p.join(',')).join(' ')}
                fill="none"
                stroke={DIAGRAM_COLORS[item.stream]}
                strokeWidth={item.stream === 'water' ? 1.4 : 2.2}
                strokeDasharray={item.stream === 'water' ? '6 4' : undefined}
                markerEnd={`url(#arrow-${item.stream})`}
                opacity={0.92}
              />
              {flow && item.label ? (
                <g>
                  <rect x={lx - width / 2} y={ly - 22} width={width} height={34} rx={3} fill="rgba(10,18,28,0.9)" stroke="#2A3B4D" />
                  <text x={lx} y={ly - 9} textAnchor="middle" fontSize="11" fill="#D8E6F2">
                    {item.label}
                  </text>
                  <text x={lx} y={ly + 5} textAnchor="middle" fontSize="9" fill="#8FA6BA">
                    {value}
                  </text>
                </g>
              ) : null}
            </g>
          );
        })}

        {(['mill', 'sump'] as const).map((key) => {
          const [cx, cy] = WATER_POS[key];
          return (
            <g key={key}>
              <rect x={cx - 30} y={cy - 16} width={60} height={32} rx={4} fill="rgba(20,33,49,0.95)" stroke="#58A6C9" strokeDasharray="4 3" />
              <text x={cx} y={cy + 4} textAnchor="middle" fontSize="11" fill="#9ED4EE">
                工艺水
              </text>
            </g>
          );
        })}

        {(Object.keys(DIAGRAM_POS) as (DeviceId | 'OUTLET')[]).map((id) => {
          const [cx, cy] = DIAGRAM_POS[id];
          if (id === 'OUTLET') {
            return (
              <g key={id}>
                <rect x={cx - 55} y={cy - 26} width={110} height={52} rx={4} fill="rgba(20,33,49,0.6)" stroke="#3B5068" strokeDasharray="4 3" />
                <text x={cx} y={cy + 4} textAnchor="middle" fontSize="10" fill="#A4B6C7">
                  下游（未建模）
                </text>
              </g>
            );
          }
          const status = s.status.byId[id];
          return (
            <g key={id} onClick={() => select(selected === id ? null : id)} className="diagram-node" data-testid={`diagram-${id}`}>
              <rect
                x={cx - 62}
                y={cy - 26}
                width={124}
                height={52}
                rx={5}
                fill={selected === id ? 'rgba(103,184,232,0.18)' : 'rgba(20,33,49,0.94)'}
                stroke={STATUS_COLOR[status]}
                strokeWidth={selected === id ? 2.4 : 1.4}
              />
              <text x={cx} y={cy - 5} textAnchor="middle" fontSize="12.5" fill="#E5EDF5">
                {DEVICES[id].name}
              </text>
              <text x={cx} y={cy + 13} textAnchor="middle" fontSize="10.5" fill={STATUS_COLOR[status]}>
                {id} · {STATUS_TEXT[status]}
              </text>
            </g>
          );
        })}

        <g transform="translate(20, 14)">
          <rect x="0" y="0" width="176" height="96" rx="4" fill="rgba(10,18,28,0.86)" stroke="#2A3B4D" />
          {[
            ['#4FB58A', '运行'],
            ['#E6AD51', '预警'],
            ['#E36C68', '报警'],
          ].map(([color, label], i) => (
            <g key={label} transform={`translate(10, ${12 + i * 17})`}>
              <circle cx="4" cy="4" r="4" fill={color} />
              <text x="14" y="8" fontSize="10.5" fill="#A4B6C7">
                {label}
              </text>
            </g>
          ))}
          <text x="10" y="72" fontSize="9.5" fill="#A4B6C7">
            实线：给矿/矿浆/返砂/溢流
          </text>
          <text x="10" y="86" fontSize="9.5" fill="#A4B6C7">
            虚线：工艺水 · 数值为同源模拟
          </text>
        </g>
      </svg>
    </div>
  );
}

export function BottomBar() {
  const s = useAppStore((x) => x.snapshot);
  const paused = useAppStore((x) => x.paused);
  const inject = useAppStore((x) => x.inject);
  const clearEvents = useAppStore((x) => x.clearEvents);
  const reset = useAppStore((x) => x.reset);
  const togglePaused = useAppStore((x) => x.togglePaused);
  const alerts = [...s.alerts].slice(-4).reverse();
  return (
    <footer className="bottom">
      <div className="alerts-strip" data-testid="alerts-list">
        <h3>事件与告警</h3>
        {alerts.length === 0 && <p className="muted">暂无事件；右侧按钮仅触发模拟故障，不连接真实设备。</p>}
        {alerts.map((a) => (
          <button
            key={a.id}
            type="button"
            className={`alert-line ${a.severity}`}
            onClick={() => useAppStore.getState().select(a.deviceId)}
          >
            <b>{clock(a.ts)}</b> {a.message}
          </button>
        ))}
      </div>
      <div className="demo">
        <div className="demo__title">
          模拟演示 <span>仅作用于本地模拟器</span>
        </div>
        <div className="demo__buttons">
          <button type="button" className="danger" onClick={() => inject('pump-flow-drop')} data-testid="event-pump">
            泵流量下降
          </button>
          <button type="button" className="danger" onClick={() => inject('bearing-heat')} data-testid="event-bearing">
            磨机轴承温升
          </button>
          <button type="button" className="danger" onClick={() => inject('classification-fault')} data-testid="event-classification">
            分级异常
          </button>
          <button type="button" onClick={clearEvents} data-testid="event-restore">
            恢复正常
          </button>
          <button type="button" onClick={togglePaused} data-testid="pause-toggle">
            {paused ? '继续模拟' : '暂停模拟'}
          </button>
          <button type="button" onClick={reset} data-testid="reset-sim">
            重置
          </button>
        </div>
      </div>
    </footer>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={title} data-testid="info-modal">
      <div className="modal">
        <header>
          <h2>{title}</h2>
          <button type="button" className="icon-button" onClick={onClose} aria-label="关闭">
            ✕
          </button>
        </header>
        <div className="modal__body">{children}</div>
      </div>
    </div>
  );
}

export function InfoModal() {
  const open = useAppStore((s) => s.infoOpen);
  const setOpen = useAppStore((s) => s.setInfoOpen);
  if (!open) return null;
  const audit = auditTopology();
  const maxFrom = Math.max(...audit.map((a) => a.fromErrorM));
  const maxTo = Math.max(...audit.map((a) => a.toErrorM));
  const gravityBad = audit.filter((a) => a.gravityOk === false || a.curveGravityOk === false);
  return (
    <Modal title="资料、假设与许可" onClose={() => setOpen(false)}>
      <section>
        <h3>产品边界</h3>
        <p>
          本页是选矿厂闭路磨矿分级工段的演示型数字孪生，不是真实厂房、控制系统或安全设计。无真实 PLC/OPC UA、无远程控制、无账号与数据库；
          上游为破碎产品，下游仅画边界，不建模浮选/浓密。需求由公开资料推导，未做现场访谈。
        </p>
      </section>
      <section>
        <h3>模拟数据与假设</h3>
        <p>
          基准（演示假设，非厂家曲线）：新给矿 60 t/h 干固体、返砂 120、旋流器给料 180、溢流 60；补水 20+60 t/h、底流水 40、溢流水 80；
          固体密度 2.7 t/m³、水 1；矿浆池容量 115 m³、初始液位 54.1%；磨机 600 kW、P80 75 μm。磨机/池/泵为一阶库存模型，分流固定，
          P80、压力、功率、温振均为简化代理；页面所有数值均标注模拟。
        </p>
      </section>
      <section>
        <h3>模型来源与许可</h3>
        {Object.values(ASSET_MANIFEST).map((asset) => (
          <p key={asset.id}>
            <b>{asset.id}</b> {asset.file} · {asset.license} · {asset.bytes.toLocaleString()} B · SHA256{' '}
            <code>{asset.sha256.slice(0, 16)}…</code>
            <br />
            来源：{asset.source}；{asset.page}
          </p>
        ))}
        <p>{OTHER_ASSETS_NOTE}</p>
      </section>
      <section>
        <h3>拓扑自检（构建时静态检查 + 实际渲染曲线采样）</h3>
        <p>
          管线端点最大误差：起点 {maxFrom.toFixed(3)} m，终点 {maxTo.toFixed(3)} m（设计容差 0.15 m）；重力回流校验：
          {gravityBad.length === 0 ? '全部通过（waypoints 与渲染曲线均无上升、正净落差）' : `失败 ${gravityBad.map((a) => a.id).join(', ')}`}。
        </p>
        <table className="audit-table">
          <thead>
            <tr>
              <th>边</th>
              <th>起点误差 m</th>
              <th>终点误差 m</th>
              <th>waypoints 重力</th>
              <th>曲线最大上升 m</th>
              <th>净落差 m</th>
            </tr>
          </thead>
          <tbody>
            {audit.map((a) => (
              <tr key={a.id}>
                <td>{a.id}</td>
                <td>{a.fromErrorM.toFixed(3)}</td>
                <td>{a.toErrorM.toFixed(3)}</td>
                <td>{a.gravityOk === null ? '—' : a.gravityOk ? 'OK' : 'FAIL'}</td>
                <td>{a.maxUpwardStepM === null ? '—' : a.maxUpwardStepM.toFixed(3)}</td>
                <td>{a.netDropM === null ? '—' : a.netDropM.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section>
        <h3>参考与复用</h3>
        <p>
          底座架构参考 C01 Factory Twin（MIT，固定 commit 59da28b）的相机/交互与测试思路，按模块选择性学习；本产品为独立实现，未整仓复制。
          球磨机为 Task 007 自制单机模型（替换含集成平台/泵池的 GLB）；旋流器、板式给料机为 CC0 声明资产（AI 生成，发布者自述权利）；
          给料仓、矿浆池、渣浆泵为自有程序化几何。详细清单见 app/docs/。
        </p>
      </section>
    </Modal>
  );
}
