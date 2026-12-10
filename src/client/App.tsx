import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import type { DashboardState, SessionResponse } from '../shared/api.js';
import type { Role, Urgency } from '../shared/domain.js';
import {
  createSession,
  fetchDashboard,
  getSession,
  resetSandbox,
  submitCompetingBatch,
  submitOrder,
  triggerBlockRoad,
  triggerFloodScenario,
  triggerVehicleBreakdown,
} from './api/clientApi.js';
import { AppHeader } from './components/AppHeader.js';
import { DecisionFeed } from './components/DecisionFeed.js';
import { OrderPanel } from './components/OrderPanel.js';
import { ResourceTables } from './components/ResourceTables.js';
import { SimulationPanel } from './components/SimulationPanel.js';

const BengaluruMap = lazy(() => import('./components/BengaluruMap.js'));

export function App() {
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [state, setState] = useState<DashboardState | null>(null);
  const [busy, setBusy] = useState(false);
  const [sseConnected, setSseConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const next = await fetchDashboard();
      setState(next);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
    }
  }, []);

  const switchSandboxRole = useCallback(
    async (role: Role) => {
      setBusy(true);
      try {
        const sess = await createSession(role);
        setSession(sess);
        await refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Session error.');
      } finally {
        setBusy(false);
      }
    },
    [refresh],
  );

  useEffect(() => {
    let cancelled = false;
    const isCancelled = (): boolean => cancelled;
    const init = async (): Promise<void> => {
      try {
        const existing = await getSession();
        const activeSess = existing ?? (await createSession('dispatcher'));
        if (isCancelled()) return;
        setSession(activeSess);
        const dash = await fetchDashboard();
        if (!isCancelled()) setState(dash);
      } catch (err) {
        if (!isCancelled()) {
          setError(err instanceof Error ? err.message : 'Initialization failed.');
        }
      }
    };
    void init();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!session || typeof EventSource === 'undefined') return;
    const source = new EventSource('/api/events');
    const onUpdate = () => {
      void refresh();
    };
    source.addEventListener('connected', () => {
      setSseConnected(true);
    });
    source.addEventListener('decision', onUpdate);
    source.addEventListener('state', onUpdate);
    source.onerror = () => {
      setSseConnected(false);
    };
    return () => {
      setSseConnected(false);
      source.close();
    };
  }, [session, refresh]);

  const runAction = async (fn: () => Promise<void>): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operation failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="app-frame">
      <a href="#main-content" className="skip-link">
        Skip to dashboard content
      </a>

      <AppHeader session={session} busy={busy} onSwitchRole={switchSandboxRole} />

      <main id="main-content" className="dashboard-main">
        {error ? (
          <div className="error-banner" role="alert">
            {error}
          </div>
        ) : null}

        {!state ? (
          <section className="card" aria-busy="true">
            <p>Initializing isolated Bengaluru relief sandbox…</p>
          </section>
        ) : (
          <>
            <div className="top-grid">
              <section className="card map-card" aria-labelledby="map-heading">
                <h2 id="map-heading">Bengaluru Situational Map</h2>
                <Suspense fallback={<p>Loading OpenStreetMap view…</p>}>
                  <BengaluruMap state={state} />
                </Suspense>
              </section>
              <SimulationPanel
                role={state.role}
                weather={state.weather}
                edges={state.roadEdges}
                vehicles={state.vehicles}
                busy={busy}
                onRunFlood={() => runAction(triggerFloodScenario)}
                onBlockRoad={(id, blocked) => runAction(() => triggerBlockRoad(id, blocked))}
                onBreakdownVehicle={(id) => runAction(() => triggerVehicleBreakdown(id))}
                onReset={() => runAction(resetSandbox)}
              />
            </div>

            <div className="mid-grid">
              <OrderPanel
                orders={state.orders}
                busy={busy}
                onSubmitOrder={(text, urg?: Urgency) => runAction(() => submitOrder(text, urg))}
                onSubmitCompeting={() => runAction(submitCompetingBatch)}
              />
              <DecisionFeed messages={state.feed} sseConnected={sseConnected} />
            </div>

            <ResourceTables state={state} />
          </>
        )}
      </main>
    </div>
  );
}
