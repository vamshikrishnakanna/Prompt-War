interface BadgeMeta {
  icon: string;
  label?: string;
  tone: 'neutral' | 'info' | 'warn' | 'danger' | 'ok';
}

const BADGE_MAP: Record<string, BadgeMeta> = {
  REQUESTED: { icon: '●', tone: 'neutral' },
  RESERVED: { icon: '◆', tone: 'info' },
  ASSIGNED: { icon: '▶', tone: 'info' },
  EN_ROUTE: { icon: '➤', tone: 'info' },
  DELIVERED: { icon: '✓', tone: 'ok' },
  REROUTING: { icon: '↻', tone: 'warn' },
  ESCALATED: { icon: '⚠', tone: 'danger' },
  CRITICAL: { icon: '▲', tone: 'danger' },
  HIGH: { icon: '●', tone: 'warn' },
  MEDIUM: { icon: '◆', tone: 'info' },
  LOW: { icon: '○', tone: 'neutral' },
  AVAILABLE: { icon: '✓', tone: 'ok' },
  BROKEN_DOWN: { icon: '✕', tone: 'danger' },
  SEVERE: { icon: '▲', tone: 'danger' },
  WARNING: { icon: '⚠', tone: 'warn' },
  WATCH: { icon: '◉', tone: 'info' },
  GEMINI: { icon: '✦', label: 'Gemini', tone: 'info' },
  RULE_FALLBACK: { icon: '⚙', label: 'Rule fallback', tone: 'warn' },
  CODE: { icon: '■', label: 'Deterministic', tone: 'neutral' },
};

export function StatusBadge({ value }: { value: string }) {
  const meta = BADGE_MAP[value] ?? { icon: '•', tone: 'neutral' };
  return (
    <span className={`badge badge-${meta.tone}`}>
      <span aria-hidden="true">{meta.icon}</span>
      <span>{meta.label ?? value}</span>
    </span>
  );
}
