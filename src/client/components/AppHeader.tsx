import type { SessionResponse } from '../../shared/api.js';
import type { Role } from '../../shared/domain.js';

interface Props {
  session: SessionResponse | null;
  busy: boolean;
  onSwitchRole: (role: Role) => Promise<void>;
}

export function AppHeader({ session, busy, onSwitchRole }: Props) {
  return (
    <header className="top-bar">
      <div>
        <h1>ReliefSwarm — Bengaluru Flood Response</h1>
        <p className="notice" role="status">
          Simulation demo — not for real emergencies. Vehicle movement and scenarios are simulated.
        </p>
      </div>
      <div className="session-controls">
        <span className="sandbox-pill">
          Sandbox: <code>{session?.sandboxId ?? 'initializing…'}</code> ({session?.role ?? 'guest'})
        </span>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={busy}
          onClick={() => {
            void onSwitchRole('dispatcher');
          }}
        >
          New Dispatcher Sandbox
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={busy}
          onClick={() => {
            void onSwitchRole('requester');
          }}
        >
          Requester Role Sandbox
        </button>
      </div>
    </header>
  );
}
