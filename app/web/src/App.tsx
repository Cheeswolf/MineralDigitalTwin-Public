import { useEffect, useState } from 'react';
import { PlantCanvas } from './scene/PlantCanvas';
import { useAppStore } from './state/store';
import {
  BottomBar,
  DetailPanel,
  DeviceList,
  InfoModal,
  KpiBar,
  Overview,
  ProcessDiagram,
  StageToolbar,
  TopBar,
} from './ui/Dashboard';

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

export function App() {
  const [webgl] = useState(hasWebGL);
  const view = useAppStore((s) => s.view);
  const setView = useAppStore((s) => s.setView);
  const selectedId = useAppStore((s) => s.selectedId);
  const showFlows = useAppStore((s) => s.showFlows);
  const snapshot = useAppStore((s) => s.snapshot);
  const select = useAppStore((s) => s.select);
  const tick = useAppStore((s) => s.tick);
  const advance = useAppStore((s) => s.advance);

  useEffect(() => {
    if (!webgl) setView('diagram');
  }, [webgl, setView]);

  useEffect(() => {
    const id = window.setInterval(() => tick(), 1000);
    return () => window.clearInterval(id);
  }, [tick]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      const state = useAppStore.getState();
      if (state.infoOpen) state.setInfoOpen(false);
      else if (state.selectedId) state.select(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    (window as unknown as Record<string, unknown>).__mdtState = () => {
      const state = useAppStore.getState();
      return {
        tick: state.snapshot.tick,
        simSeconds: state.snapshot.simSeconds,
        history: state.history.length,
        firstTick: state.history[0]?.tick ?? null,
        firstSeconds: state.history[0]?.simSeconds ?? null,
        lastTick: state.history.at(-1)?.tick ?? null,
        lastSeconds: state.history.at(-1)?.simSeconds ?? null,
        alerts: state.snapshot.alerts.length,
        selected: state.selectedId,
        view: state.view,
        paused: state.paused,
      };
    };
    return () => {
      delete (window as unknown as Record<string, unknown>).__mdtState;
    };
  }, []);

  const diagramVisible = !webgl || view === 'diagram';

  return (
    <div className="app" data-webgl={webgl ? 'yes' : 'no'}>
      <TopBar />
      <KpiBar />
      <main className="main">
        <DeviceList />
        <section className="stage">
          <StageToolbar />
          <div className={`canvas-host${diagramVisible ? ' hidden' : ''}`} data-testid="canvas-host">
            {webgl ? (
              <PlantCanvas
                snapshot={snapshot}
                selectedId={selectedId}
                active={!diagramVisible}
                showFlows={showFlows}
                onSelect={select}
                onAdvance={advance}
              />
            ) : null}
          </div>
          {diagramVisible ? <ProcessDiagram /> : null}
          {!webgl ? (
            <div className="webgl-note" role="status" data-testid="webgl-fallback">
              当前浏览器不支持 WebGL：已显示同源工艺图、设备列表与实时数据；三维视图不可用，且回退不替代三维交付。
            </div>
          ) : null}
          <div className="legend">
            <span>
              <i style={{ background: '#9DB2C6' }} />
              新给矿
            </span>
            <span>
              <i style={{ background: '#6E93AE' }} />
              矿浆
            </span>
            <span>
              <i style={{ background: '#C08A4A' }} />
              返砂
            </span>
            <span>
              <i style={{ background: '#67B8E8' }} />
              溢流
            </span>
            <span>
              <i style={{ background: '#58A6C9' }} />
              水
            </span>
          </div>
        </section>
        <aside className="panel right" aria-label="详情">
          <h2 className="panel__title">{selectedId ? '设备详情' : '工段概况'}</h2>
          {selectedId ? <DetailPanel /> : <Overview />}
        </aside>
      </main>
      <BottomBar />
      <InfoModal />
    </div>
  );
}
