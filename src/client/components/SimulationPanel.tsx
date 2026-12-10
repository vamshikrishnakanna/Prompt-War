import { useState } from 'react';
import type { RoadEdge, Role, Vehicle, WeatherSnapshot } from '../../shared/domain.js';
import { StatusBadge } from './StatusBadge.js';

interface Props {
  role: Role;
  weather: WeatherSnapshot;
  edges: RoadEdge[];
  vehicles: Vehicle[];
  busy: boolean;
  onRunFlood: () => Promise<void>;
  onBlockRoad: (edgeId: string, blocked: boolean) => Promise<void>;
  onBreakdownVehicle: (vehicleId: string) => Promise<void>;
  onReset: () => Promise<void>;
}

export function SimulationPanel({
  role,
  weather,
  edges,
  vehicles,
  busy,
  onRunFlood,
  onBlockRoad,
  onBreakdownVehicle,
  onReset,
}: Props) {
  const [selectedEdgeId, setSelectedEdgeId] = useState(edges[14]?.id ?? edges[0]?.id ?? '');
  const [selectedVehicleId, setSelectedVehicleId] = useState(vehicles[0]?.id ?? '');

  const currentEdge = edges.find((e) => e.id === selectedEdgeId) ?? edges[0];
  const isDispatcher = role === 'dispatcher';

  return (
    <section className="card" aria-labelledby="sim-heading">
      <div className="panel-header">
        <h2 id="sim-heading">Weather &amp; Simulation Controls</h2>
        <StatusBadge
          value={weather.floodRiskLevel === 'HIGH' ? 'SEVERE' : weather.floodRiskLevel}
        />
      </div>

      <dl className="weather-grid">
        <div>
          <dt>Condition</dt>
          <dd>{weather.conditionLabel}</dd>
        </div>
        <div>
          <dt>Temp / Rain</dt>
          <dd>
            {weather.temperatureC}°C · {weather.precipitationMm} mm/h
          </dd>
        </div>
        <div>
          <dt>3h Forecast</dt>
          <dd>{weather.forecastNext3HoursMm} mm</dd>
        </div>
        <div>
          <dt>Source</dt>
          <dd>{weather.source}</dd>
        </div>
      </dl>

      {!isDispatcher ? (
        <p className="notice" role="status">
          Requester role active: simulation controls require Dispatcher role.
        </p>
      ) : (
        <div className="sim-controls">
          <div className="sim-row">
            <button
              type="button"
              className="btn btn-danger"
              disabled={busy}
              onClick={() => {
                void onRunFlood();
              }}
            >
              Run flood scenario
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy}
              onClick={() => {
                void onReset();
              }}
            >
              Reset sandbox
            </button>
          </div>

          <div className="sim-row">
            <label htmlFor="road-select">Road corridor</label>
            <select
              id="road-select"
              value={selectedEdgeId}
              onChange={(e) => {
                setSelectedEdgeId(e.target.value);
              }}
            >
              {edges.map((edge) => (
                <option key={edge.id} value={edge.id}>
                  {edge.name} ({edge.blocked ? 'BLOCKED' : 'OPEN'})
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy || !currentEdge}
              onClick={() => {
                if (currentEdge) {
                  void onBlockRoad(currentEdge.id, !currentEdge.blocked);
                }
              }}
            >
              {currentEdge?.blocked ? 'Unblock road' : 'Block a road'}
            </button>
          </div>

          <div className="sim-row">
            <label htmlFor="vehicle-select">Fleet vehicle</label>
            <select
              id="vehicle-select"
              value={selectedVehicleId}
              onChange={(e) => {
                setSelectedVehicleId(e.target.value);
              }}
            >
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} ({v.status})
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy || !selectedVehicleId}
              onClick={() => {
                if (selectedVehicleId) {
                  void onBreakdownVehicle(selectedVehicleId);
                }
              }}
            >
              Break down a vehicle
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
