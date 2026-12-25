import type { RouteOption } from '../types/satss';
import { buildRoutesBetween } from '../data/mockData';

const ROUTE_STYLES: Array<{
  id: string;
  name: string;
  label: RouteOption['label'];
  color: string;
  roadCondition: RouteOption['roadCondition'];
  trafficCondition: RouteOption['trafficCondition'];
  availability: RouteOption['availability'];
}> = [
  {
    id: 'R1',
    name: 'Route 1 — Fastest Road (OSRM)',
    label: 'Fastest route',
    color: '#10b981',
    roadCondition: 'Good',
    trafficCondition: 'Clear',
    availability: 'Open',
  },
  {
    id: 'R2',
    name: 'Route 2 — Alternative Road (OSRM)',
    label: 'Shorter distance',
    color: '#f59e0b',
    roadCondition: 'Moderate',
    trafficCondition: 'Moderate',
    availability: 'Open',
  },
  {
    id: 'R3',
    name: 'Route 3 — Bypass Road (OSRM)',
    label: 'Alternative route',
    color: '#3b82f6',
    roadCondition: 'Good',
    trafficCondition: 'Clear',
    availability: 'Open',
  },
];

async function queryOSRM(coords: [number, number][]): Promise<any[]> {
  const path = coords.map(([lat, lng]) => `${lng},${lat}`).join(';');
  const url = `https://router.project-osrm.org/route/v1/driving/${path}?overview=full&geometries=geojson&alternatives=true`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
  const data = await res.json();
  return Array.isArray(data?.routes) ? data.routes : [];
}

/**
 * Fetches 2–3 real road-snapped routes from the public Open Source Routing Machine (OSRM) API.
 * If OSRM returns only 1 direct route (common on short urban hops), requests an additional
 * road route through a slight perpendicular waypoint so the driver always has multiple options.
 */
export async function fetchOSRMRoutes(
  start: [number, number],
  end: [number, number]
): Promise<RouteOption[]> {
  try {
    let rawRoutes = await queryOSRM([start, end]);

    if (rawRoutes.length < 2) {
      const midLat = (start[0] + end[0]) / 2;
      const midLng = (start[1] + end[1]) / 2;
      const dLat = end[0] - start[0];
      const dLng = end[1] - start[1];
      const offset = 0.004;
      const via1: [number, number] = [midLat - dLng * 0.4 + offset, midLng + dLat * 0.4];
      const via2: [number, number] = [midLat + dLng * 0.4 - offset, midLng - dLat * 0.4];

      try {
        const alt1 = await queryOSRM([start, via1, end]);
        if (alt1[0]) rawRoutes = [...rawRoutes, alt1[0]];
      } catch {
        // ignore single alt error
      }

      if (rawRoutes.length < 3) {
        try {
          const alt2 = await queryOSRM([start, via2, end]);
          if (alt2[0]) rawRoutes = [...rawRoutes, alt2[0]];
        } catch {
          // ignore single alt error
        }
      }
    }

    if (rawRoutes.length === 0) {
      return buildRoutesBetween(start, end);
    }

    return rawRoutes.slice(0, 3).map((r: any, idx: number) => {
      const style = ROUTE_STYLES[idx] ?? ROUTE_STYLES[0];
      const coords: [number, number][] = (r.geometry?.coordinates ?? []).map(
        (pair: [number, number]) => [pair[1], pair[0]]
      );
      return {
        ...style,
        distanceKm: Math.round((r.distance / 1000) * 100) / 100,
        estimatedMinutes: Math.max(1, Math.round((r.duration / 60) * 10) / 10),
        coordinates: coords.length >= 2 ? coords : [start, end],
      };
    });
  } catch {
    return buildRoutesBetween(start, end);
  }
}
