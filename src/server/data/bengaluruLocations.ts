import type { HazardZone, Shelter, Vehicle, Warehouse } from '../../shared/domain.js';

export function createSeedWarehouses(): Warehouse[] {
  return [
    {
      id: 'wh-yelahanka',
      name: 'Yelahanka Central Depot',
      area: 'North Bengaluru',
      nodeId: 'n-yelahanka',
      coord: { lat: 13.1007, lng: 77.5963 },
      stock: { water_liters: 800, food_kits: 300, medical_kits: 140, blankets: 220 },
    },
    {
      id: 'wh-whitefield',
      name: 'Whitefield Logistics Hub',
      area: 'East Bengaluru',
      nodeId: 'n-whitefield',
      coord: { lat: 12.9698, lng: 77.7499 },
      stock: { water_liters: 600, food_kits: 260, medical_kits: 110, blankets: 180 },
    },
    {
      id: 'wh-jayanagar',
      name: 'Jayanagar Relief Store',
      area: 'South Bengaluru',
      nodeId: 'n-jayanagar',
      coord: { lat: 12.925, lng: 77.5938 },
      stock: { water_liters: 500, food_kits: 220, medical_kits: 160, blankets: 200 },
    },
    {
      id: 'wh-peenya',
      name: 'Peenya Industrial Reserve',
      area: 'West Bengaluru',
      nodeId: 'n-peenya',
      coord: { lat: 13.0285, lng: 77.5197 },
      stock: { water_liters: 900, food_kits: 350, medical_kits: 120, blankets: 260 },
    },
  ];
}

export function createSeedShelters(): Shelter[] {
  return [
    {
      id: 'sh-koramangala',
      name: 'Koramangala Indoor Stadium',
      area: 'Koramangala',
      nodeId: 'n-koramangala',
      coord: { lat: 12.9352, lng: 77.6245 },
      capacity: 400,
      currentOccupants: 210,
    },
    {
      id: 'sh-bellandur',
      name: 'Bellandur Lake Community Hall',
      area: 'Bellandur',
      nodeId: 'n-bellandur',
      coord: { lat: 12.926, lng: 77.6762 },
      capacity: 350,
      currentOccupants: 245,
    },
    {
      id: 'sh-indiranagar',
      name: 'Indiranagar BDA Complex',
      area: 'Indiranagar',
      nodeId: 'n-indiranagar',
      coord: { lat: 12.9784, lng: 77.6408 },
      capacity: 300,
      currentOccupants: 140,
    },
    {
      id: 'sh-hebbal',
      name: 'Hebbal Flyover Relief Camp',
      area: 'Hebbal',
      nodeId: 'n-hebbal',
      coord: { lat: 13.0358, lng: 77.597 },
      capacity: 250,
      currentOccupants: 115,
    },
    {
      id: 'sh-electronic',
      name: 'Electronic City Phase 1 Camp',
      area: 'Electronic City',
      nodeId: 'n-electronic',
      coord: { lat: 12.8452, lng: 77.6602 },
      capacity: 350,
      currentOccupants: 165,
    },
  ];
}

export function createSeedVehicles(): Vehicle[] {
  return [
    {
      id: 'veh-1',
      name: 'Garuda-01',
      type: 'Heavy Relief Truck',
      capacityUnits: 600,
      status: 'AVAILABLE',
      currentNodeId: 'n-peenya',
      coord: { lat: 13.0285, lng: 77.5197 },
      assignedOrderId: null,
      routeProgressIndex: 0,
    },
    {
      id: 'veh-2',
      name: 'Kaveri-02',
      type: '4x4 High-Clearance Van',
      capacityUnits: 320,
      status: 'AVAILABLE',
      currentNodeId: 'n-yelahanka',
      coord: { lat: 13.1007, lng: 77.5963 },
      assignedOrderId: null,
      routeProgressIndex: 0,
    },
    {
      id: 'veh-3',
      name: 'Nandi-03',
      type: 'Medium Supply Truck',
      capacityUnits: 420,
      status: 'AVAILABLE',
      currentNodeId: 'n-whitefield',
      coord: { lat: 12.9698, lng: 77.7499 },
      assignedOrderId: null,
      routeProgressIndex: 0,
    },
    {
      id: 'veh-4',
      name: 'Cauvery-04',
      type: 'Rapid Medical Van',
      capacityUnits: 240,
      status: 'AVAILABLE',
      currentNodeId: 'n-jayanagar',
      coord: { lat: 12.925, lng: 77.5938 },
      assignedOrderId: null,
      routeProgressIndex: 0,
    },
    {
      id: 'veh-5',
      name: 'Tungabhadra-05',
      type: 'Heavy Relief Truck',
      capacityUnits: 550,
      status: 'AVAILABLE',
      currentNodeId: 'n-jayanagar',
      coord: { lat: 12.925, lng: 77.5938 },
      assignedOrderId: null,
      routeProgressIndex: 0,
    },
  ];
}

export function createSeedHazards(): HazardZone[] {
  return [
    {
      id: 'hz-varthur-watch',
      name: 'Varthur Lake Overflow Watch',
      center: { lat: 12.9415, lng: 77.741 },
      radiusKm: 0.9,
      severity: 'WATCH',
      source: 'WEATHER',
      active: true,
      createdAt: new Date().toISOString(),
    },
  ];
}
