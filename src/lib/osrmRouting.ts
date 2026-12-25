import type { RouteOption } from '../types/satss';
import { buildRoutesBetween } from '../data/mockData';

/**
 * Fetches real road-snapped routes from the public Open Source Routing Machine (OSRM) API.
 * Falls back gracefully to realistic curved routes if offline or rate-limited.
 */
export async function fetchOSRMRoutes(
  start: [number, number],
  end: [number, number]
): Promise<RouteOption[]> {
  try {
    const url =
      `https://router.project-osrm.org/route/v1/driving/` +
      `${start[1]},${start[0]};${end[1]},${end[0]}` +
      `?overview=full&geometries=geojson&alternatives=true`;

    const res = await fetch(url);
    if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
    const data = await res.json();

    if (!data?.routes || !Array.isArray(data.routes) || data.routes.length === 0) {
      return buildRoutesBetween(start, end);
    }

    const styles: Array<{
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

    return data.routes.slice(0, 3).map((r: any, idx: number) => {
      const style = styles[idx] ?? styles[0];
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
