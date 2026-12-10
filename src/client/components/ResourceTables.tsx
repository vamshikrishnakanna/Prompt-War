import { useState } from 'react';
import type { DashboardState } from '../../shared/api.js';
import { StatusBadge } from './StatusBadge.js';

type TabKey = 'inventory' | 'fleet' | 'shelters' | 'hazards';

export function ResourceTables({ state }: { state: DashboardState }) {
  const [tab, setTab] = useState<TabKey>('inventory');

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: 'inventory', label: `Inventory (${state.warehouses.length})` },
    { key: 'fleet', label: `Fleet (${state.vehicles.length})` },
    { key: 'shelters', label: `Shelters (${state.shelters.length})` },
    { key: 'hazards', label: `Hazards & Roads (${state.hazards.length})` },
  ];

  return (
    <section className="card" aria-labelledby="resources-heading">
      <h2 id="resources-heading">Situational Data Tables (Accessible Map Equivalent)</h2>
      <div className="tab-list" role="tablist" aria-label="Resource categories">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            id={`tab-${t.key}`}
            aria-selected={tab === t.key}
            aria-controls={`panel-${t.key}`}
            className={`btn ${tab === t.key ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => {
              setTab(t.key);
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div
        id={`panel-${tab}`}
        role="tabpanel"
        aria-labelledby={`tab-${tab}`}
        className="table-scroll"
      >
        {tab === 'inventory' && (
          <table>
            <thead>
              <tr>
                <th scope="col">Warehouse</th>
                <th scope="col">Area</th>
                <th scope="col">Water (L)</th>
                <th scope="col">Food Kits</th>
                <th scope="col">Medical Kits</th>
                <th scope="col">Blankets</th>
              </tr>
            </thead>
            <tbody>
              {state.warehouses.map((w) => (
                <tr key={w.id}>
                  <td>{w.name}</td>
                  <td>{w.area}</td>
                  <td>{w.stock.water_liters}</td>
                  <td>{w.stock.food_kits}</td>
                  <td>{w.stock.medical_kits}</td>
                  <td>{w.stock.blankets}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === 'fleet' && (
          <table>
            <thead>
              <tr>
                <th scope="col">Vehicle (Simulated)</th>
                <th scope="col">Type</th>
                <th scope="col">Status</th>
                <th scope="col">Capacity</th>
                <th scope="col">Location Node</th>
                <th scope="col">Order</th>
              </tr>
            </thead>
            <tbody>
              {state.vehicles.map((v) => (
                <tr key={v.id}>
                  <td>{v.name}</td>
                  <td>{v.type}</td>
                  <td>
                    <StatusBadge value={v.status} />
                  </td>
                  <td>{v.capacityUnits}</td>
                  <td>
                    <code>{v.currentNodeId}</code>
                  </td>
                  <td>{v.assignedOrderId ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === 'shelters' && (
          <table>
            <thead>
              <tr>
                <th scope="col">Shelter</th>
                <th scope="col">Area</th>
                <th scope="col">Occupants</th>
                <th scope="col">Capacity</th>
                <th scope="col">Node</th>
              </tr>
            </thead>
            <tbody>
              {state.shelters.map((s) => (
                <tr key={s.id}>
                  <td>{s.name}</td>
                  <td>{s.area}</td>
                  <td>{s.currentOccupants}</td>
                  <td>{s.capacity}</td>
                  <td>
                    <code>{s.nodeId}</code>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === 'hazards' && (
          <table>
            <thead>
              <tr>
                <th scope="col">Hazard / Corridor</th>
                <th scope="col">Severity / State</th>
                <th scope="col">Details</th>
              </tr>
            </thead>
            <tbody>
              {state.hazards.map((h) => (
                <tr key={h.id}>
                  <td>{h.name}</td>
                  <td>
                    <StatusBadge value={h.severity} />
                  </td>
                  <td>
                    Radius {h.radiusKm} km ({h.source})
                  </td>
                </tr>
              ))}
              {state.roadEdges
                .filter((e) => e.blocked)
                .map((e) => (
                  <tr key={e.id}>
                    <td>{e.name}</td>
                    <td>
                      <StatusBadge value="BROKEN_DOWN" />
                    </td>
                    <td>Road blocked ({e.distanceKm} km)</td>
                  </tr>
                ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
