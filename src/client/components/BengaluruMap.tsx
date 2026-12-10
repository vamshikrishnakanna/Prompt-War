import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import type { DashboardState } from '../../shared/api.js';

interface Props {
  state: DashboardState;
}

function drawRoadNetwork(layer: L.LayerGroup, state: DashboardState): void {
  const nodeMap = new Map(state.roadNodes.map((n) => [n.id, n]));
  for (const edge of state.roadEdges) {
    const a = nodeMap.get(edge.from);
    const b = nodeMap.get(edge.to);
    if (!a || !b) continue;
    L.polyline(
      [
        [a.coord.lat, a.coord.lng],
        [b.coord.lat, b.coord.lng],
      ],
      {
        color: edge.blocked ? '#b91c1c' : '#94a3b8',
        weight: edge.blocked ? 4 : 2,
        dashArray: edge.blocked ? '6 6' : undefined,
        opacity: edge.blocked ? 0.9 : 0.55,
      },
    )
      .bindPopup(`${edge.name} (${edge.blocked ? 'BLOCKED' : 'OPEN'})`)
      .addTo(layer);
  }
}

function drawHazardsAndRoutes(layer: L.LayerGroup, state: DashboardState): void {
  for (const hz of state.hazards) {
    if (!hz.active) continue;
    L.circle([hz.center.lat, hz.center.lng], {
      radius: hz.radiusKm * 1000,
      color: hz.severity === 'SEVERE' ? '#991b1b' : '#b45309',
      fillColor: hz.severity === 'SEVERE' ? '#ef4444' : '#f59e0b',
      fillOpacity: 0.28,
      weight: 2,
    })
      .bindPopup(`${hz.name} (${hz.severity}, ${hz.radiusKm} km)`)
      .addTo(layer);
  }
  for (const order of state.orders) {
    if (!order.activeRoute || order.status === 'DELIVERED') continue;
    const pts = order.activeRoute.waypoints.map((w) => [w.lat, w.lng] as [number, number]);
    L.polyline(pts, { color: '#1d4ed8', weight: 5, opacity: 0.9 })
      .bindPopup(`Active Route for ${order.id} (${order.status})`)
      .addTo(layer);
  }
}

function drawEntities(layer: L.LayerGroup, state: DashboardState): void {
  for (const wh of state.warehouses) {
    L.circleMarker([wh.coord.lat, wh.coord.lng], {
      radius: 8,
      color: '#0f172a',
      fillColor: '#0284c7',
      fillOpacity: 0.95,
      weight: 2,
    })
      .bindPopup(`Depot: ${wh.name} (${wh.area})`)
      .addTo(layer);
  }
  for (const sh of state.shelters) {
    L.circleMarker([sh.coord.lat, sh.coord.lng], {
      radius: 8,
      color: '#0f172a',
      fillColor: '#15803d',
      fillOpacity: 0.95,
      weight: 2,
    })
      .bindPopup(`Shelter: ${sh.name} (${sh.currentOccupants}/${sh.capacity})`)
      .addTo(layer);
  }
  for (const veh of state.vehicles) {
    L.circleMarker([veh.coord.lat, veh.coord.lng], {
      radius: 7,
      color: '#ffffff',
      fillColor: veh.status === 'BROKEN_DOWN' ? '#b91c1c' : '#7c3aed',
      fillOpacity: 1,
      weight: 2,
    })
      .bindPopup(`Vehicle (simulated): ${veh.name} — ${veh.status}`)
      .addTo(layer);
  }
}

export default function BengaluruMap({ state }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, { center: [12.955, 77.635], zoom: 11 });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);
    const layerGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerRef.current = layerGroup;

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      const layer = layerRef.current;
      if (!layer) return;
      layer.clearLayers();
      drawRoadNetwork(layer, state);
      drawHazardsAndRoutes(layer, state);
      drawEntities(layer, state);
    }, 150);
    return () => {
      clearTimeout(timer);
    };
  }, [state]);

  return (
    <div className="map-wrapper">
      <div
        ref={containerRef}
        className="leaflet-canvas"
        role="region"
        aria-label="Bengaluru emergency supply map (interactive visual view; full data also in tables below)"
      />
      <p className="map-legend">
        <strong>Legend:</strong> Blue = Depot · Green = Shelter · Purple = Simulated Vehicle · Red
        Circle = Hazard Zone · Solid Blue = Active Safe Route · Dashed Red = Blocked Road
      </p>
    </div>
  );
}
