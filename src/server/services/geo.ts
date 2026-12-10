import type { Coord } from '../../shared/domain.js';

const EARTH_RADIUS_KM = 6371;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineKm(a: Coord, b: Coord): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Shortest distance (km) from point P to line segment AB using local equirectangular projection.
 * Accurate within a few meters at city scale (Bengaluru ~30 km across).
 */
export function pointToSegmentDistanceKm(point: Coord, segA: Coord, segB: Coord): number {
  const refLatRad = toRadians((segA.lat + segB.lat) / 2);
  const kmPerDegLat = 111.32;
  const kmPerDegLng = 111.32 * Math.cos(refLatRad);

  const ax = segA.lng * kmPerDegLng;
  const ay = segA.lat * kmPerDegLat;
  const bx = segB.lng * kmPerDegLng;
  const by = segB.lat * kmPerDegLat;
  const px = point.lng * kmPerDegLng;
  const py = point.lat * kmPerDegLat;

  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    return Math.hypot(px - ax, py - ay);
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  const closestX = ax + t * dx;
  const closestY = ay + t * dy;
  return Math.hypot(px - closestX, py - closestY);
}
