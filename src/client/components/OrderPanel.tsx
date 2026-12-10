import { useState, type SyntheticEvent } from 'react';
import type { ReliefOrder, Urgency } from '../../shared/domain.js';
import { StatusBadge } from './StatusBadge.js';

interface Props {
  orders: ReliefOrder[];
  busy: boolean;
  onSubmitOrder: (freeText: string, urgency?: Urgency) => Promise<void>;
  onSubmitCompeting: () => Promise<void>;
}

const PRESETS = [
  {
    label: 'Bellandur Flood Kits',
    text: 'Critical flooding near Bellandur Lake Hall. Need 250 water liters and 90 food kits for 180 evacuees immediately.',
  },
  {
    label: 'Koramangala Medical SOS',
    text: 'SOS medical emergency at Koramangala Indoor Stadium: send 60 medical kits and 80 blankets for 150 people.',
  },
  {
    label: 'Split-Depot Water',
    text: 'Urgent 1300 water liters needed at Indiranagar BDA Complex for 300 displaced residents.',
  },
];

export function OrderPanel({ orders, busy, onSubmitOrder, onSubmitCompeting }: Props) {
  const [text, setText] = useState(PRESETS[0]?.text ?? '');
  const [urgency, setUrgency] = useState<'' | Urgency>('');

  async function handleSubmit(e: SyntheticEvent): Promise<void> {
    e.preventDefault();
    if (!text.trim()) return;
    await onSubmitOrder(text.trim(), urgency || undefined);
  }

  return (
    <section className="card" aria-labelledby="orders-heading">
      <h2 id="orders-heading">Relief Orders &amp; Autonomous Dispatch</h2>

      <form
        className="order-form"
        onSubmit={(e) => {
          void handleSubmit(e);
        }}
      >
        <div className="field">
          <label htmlFor="relief-request-input">Free-text relief request</label>
          <textarea
            id="relief-request-input"
            rows={3}
            value={text}
            maxLength={500}
            onChange={(e) => {
              setText(e.target.value);
            }}
            placeholder="Describe shelter, items, quantities, people affected, and urgency…"
            required
          />
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor="urgency-select">Urgency (optional override)</label>
            <select
              id="urgency-select"
              value={urgency}
              onChange={(e) => {
                setUrgency(e.target.value as '' | Urgency);
              }}
            >
              <option value="">Auto-detect (Intake Agent)</option>
              <option value="CRITICAL">CRITICAL</option>
              <option value="HIGH">HIGH</option>
              <option value="MEDIUM">MEDIUM</option>
              <option value="LOW">LOW</option>
            </select>
          </div>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Coordinating…' : 'Submit Relief Request'}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={busy}
            onClick={() => {
              void onSubmitCompeting();
            }}
          >
            Test Competing Orders
          </button>
        </div>

        <div className="preset-row" role="group" aria-label="Example relief scenarios">
          {PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              className="btn btn-chip"
              onClick={() => {
                setText(p.text);
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
      </form>

      <div className="table-scroll" role="region" aria-label="Relief orders table">
        <table>
          <thead>
            <tr>
              <th scope="col">Order</th>
              <th scope="col">Shelter</th>
              <th scope="col">Supplies</th>
              <th scope="col">Urgency</th>
              <th scope="col">Status</th>
              <th scope="col">Vehicle &amp; Route</th>
              <th scope="col">Coordinator Reason</th>
            </tr>
          </thead>
          <tbody>
            {orders.length === 0 ? (
              <tr>
                <td colSpan={7}>
                  No relief orders yet. Submit a request above to start autonomous coordination.
                </td>
              </tr>
            ) : (
              orders.map((ord) => (
                <tr key={ord.id}>
                  <td>
                    <code>{ord.id}</code>
                  </td>
                  <td>{ord.shelterName}</td>
                  <td>{ord.items.map((i) => `${i.quantity} ${i.item}`).join(', ')}</td>
                  <td>
                    <StatusBadge value={ord.urgency} />
                  </td>
                  <td>
                    <StatusBadge value={ord.status} />
                  </td>
                  <td>
                    {ord.assignedVehicleName ?? 'None'}
                    {ord.activeRoute
                      ? ` (${ord.activeRoute.totalDistanceKm} km, ${ord.activeRoute.estimatedMinutes} min, risk ${ord.activeRoute.riskScore})`
                      : ''}
                  </td>
                  <td>{ord.statusReason}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
