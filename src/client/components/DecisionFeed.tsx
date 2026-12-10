import type { DecisionSource, IncidentMessage } from '../../shared/domain.js';
import { StatusBadge } from './StatusBadge.js';

interface Props {
  messages: IncidentMessage[];
  sseConnected: boolean;
}

function sourceLabel(source: DecisionSource | undefined): string {
  if (source === 'GEMINI') return 'Gemini';
  if (source === 'RULE_FALLBACK') return 'Rule-based fallback';
  return 'Deterministic';
}

export function DecisionFeed({ messages, sseConnected }: Props) {
  const latest = messages[0];

  return (
    <section className="card" aria-labelledby="feed-heading">
      <div className="panel-header">
        <h2 id="feed-heading">Live Agent Decision Feed</h2>
        <span className="sse-status">{sseConnected ? '● SSE Live' : '○ Connecting…'}</span>
      </div>

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {latest
          ? `${latest.agent} (${sourceLabel(latest.decisionSource)}): ${latest.summary}. ${latest.reason}`
          : ''}
      </div>

      <ul className="feed-list">
        {messages.map((m) => (
          <li key={m.id} className="feed-item">
            <div className="feed-meta">
              <StatusBadge
                value={
                  m.kind === 'ESCALATION' ? 'ESCALATED' : m.kind === 'WARNING' ? 'WARNING' : 'WATCH'
                }
              />
              <strong>{m.agent}</strong>
              <StatusBadge value={m.decisionSource ?? 'CODE'} />
              {m.orderId ? <code>{m.orderId}</code> : null}
              <time dateTime={m.createdAt}>
                {new Date(m.createdAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })}
              </time>
            </div>
            <p className="feed-summary">{m.summary}</p>
            <p className="feed-reason">{m.reason}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
