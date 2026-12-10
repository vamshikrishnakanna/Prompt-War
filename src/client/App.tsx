import { useEffect, useState } from 'react';
import { HealthResponseSchema, type HealthResponse } from '../shared/health.js';

export function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/health')
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`Health check returned ${res.status}`);
        }
        const json: unknown = await res.json();
        return HealthResponseSchema.parse(json);
      })
      .then((data) => {
        if (active) {
          setHealth(data);
        }
      })
      .catch(() => {
        if (active) {
          setError('Unable to reach backend health endpoint.');
        }
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="shell">
      <header className="banner">
        <h1>ReliefSwarm</h1>
        <p className="notice" role="status">
          Simulation demo for Bengaluru urban flood relief — not for real emergencies.
        </p>
      </header>
      <section className="status-card" aria-labelledby="service-status-heading">
        <h2 id="service-status-heading">Service Status</h2>
        {error ? (
          <p role="alert">{error}</p>
        ) : health ? (
          <dl>
            <dt>Status</dt>
            <dd>{health.status}</dd>
            <dt>Mode</dt>
            <dd>{health.mode}</dd>
            <dt>Version</dt>
            <dd>{health.version}</dd>
          </dl>
        ) : (
          <p>Checking service health…</p>
        )}
      </section>
    </main>
  );
}
