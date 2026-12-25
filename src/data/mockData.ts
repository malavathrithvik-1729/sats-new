import type {
  Ambulance,
  EmergencyCase,
  Hospital,
  RoadCondition,
  RouteOption,
  SATSSState,
  SimulatedVehicle,
  WeatherInfo,
} from '../types/satss';

// Center: Hyderabad, Telangana (realistic urban grid)
export const DEFAULT_CENTER: [number, number] = [17.385, 78.4867];

// STRICTLY GOVERNMENT HOSPITALS ONLY — NO PRIVATE HOSPITALS
export const GOVERNMENT_HOSPITALS: Hospital[] = [
  {
    id: 'GOV-H01',
    name: 'Osmania General Hospital',
    address: 'Afzal Gunj, Hyderabad, Telangana 500012',
    lat: 17.3753,
    lng: 78.4744,
    type: 'Government General Hospital',
    isGovernment: true,
    bedsAvailable: 42,
    phone: '040-24600146',
  },
  {
    id: 'GOV-H02',
    name: 'Gandhi Government Hospital',
    address: 'Musheerabad, Secunderabad, Telangana 500003',
    lat: 17.4241,
    lng: 78.5042,
    type: 'Government Medical College',
    isGovernment: true,
    bedsAvailable: 35,
    phone: '040-27505566',
  },
  {
    id: 'GOV-H03',
    name: 'Nizam’s Institute of Medical Sciences (NIMS)',
    address: 'Punjagutta, Hyderabad, Telangana 500082',
    lat: 17.4216,
    lng: 78.4517,
    type: 'Government Trauma Center',
    isGovernment: true,
    bedsAvailable: 18,
    phone: '040-23489000',
  },
  {
    id: 'GOV-H04',
    name: 'District Hospital King Koti',
    address: 'King Koti Rd, Abids, Hyderabad, Telangana 500001',
    lat: 17.3887,
    lng: 78.4797,
    type: 'District Hospital',
    isGovernment: true,
    bedsAvailable: 27,
    phone: '040-24756199',
  },
  {
    id: 'GOV-H05',
    name: 'Government Fever Hospital (Nallakunta)',
    address: 'Nallakunta, Hyderabad, Telangana 500044',
    lat: 17.3965,
    lng: 78.5098,
    type: 'Government General Hospital',
    isGovernment: true,
    bedsAvailable: 54,
    phone: '040-27662111',
  },
];

export const INITIAL_AMBULANCES: Ambulance[] = [
  {
    id: 'AMB-101',
    driverName: 'Rajesh Kumar',
    driverPhone: '+91 98480 11201',
    status: 'available',
    lat: 17.396,
    lng: 78.468,
    assignedCaseId: null,
    vehicleNumber: 'TS-09-EG-1081',
    experienceYears: 7,
    rating: 4.9,
    currentRouteId: null,
    etaMinutes: null,
  },
  {
    id: 'AMB-102',
    driverName: 'Srinivas Rao',
    driverPhone: '+91 98480 11202',
    status: 'available',
    lat: 17.412,
    lng: 78.495,
    assignedCaseId: null,
    vehicleNumber: 'TS-09-EG-1082',
    experienceYears: 5,
    rating: 4.8,
    currentRouteId: null,
    etaMinutes: null,
  },
  {
    id: 'AMB-103',
    driverName: 'Venkatesh Reddy',
    driverPhone: '+91 98480 11203',
    status: 'available',
    lat: 17.372,
    lng: 78.502,
    assignedCaseId: null,
    vehicleNumber: 'TS-09-EG-1083',
    experienceYears: 9,
    rating: 4.9,
    currentRouteId: null,
    etaMinutes: null,
  },
  {
    id: 'AMB-104',
    driverName: 'Mohammed Imran',
    driverPhone: '+91 98480 11204',
    status: 'offline',
    lat: 17.405,
    lng: 78.445,
    assignedCaseId: null,
    vehicleNumber: 'TS-09-EG-1084',
    experienceYears: 4,
    rating: 4.7,
    currentRouteId: null,
    etaMinutes: null,
  },
];

export const INITIAL_CASES: EmergencyCase[] = [
  {
    id: 'SATSS-1001',
    userLocation: 'Tank Bund Road, Near Necklace Rd Circle',
    lat: 17.4139,
    lng: 78.4744,
    victims: 1,
    description: 'Minor two-wheeler skid on wet asphalt; rider conscious.',
    status: 'Completed',
    assignedAmbulanceId: 'AMB-102',
    targetHospitalId: 'GOV-H02',
    selectedRouteId: 'R1',
    createdAt: new Date(Date.now() - 1000 * 60 * 95).toISOString(),
    updatedAt: new Date(Date.now() - 1000 * 60 * 50).toISOString(),
  },
];

export function calculateDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

export function getNearestGovernmentHospital(lat: number, lng: number): Hospital {
  return [...GOVERNMENT_HOSPITALS].sort(
    (a, b) => calculateDistanceKm(lat, lng, a.lat, a.lng) - calculateDistanceKm(lat, lng, b.lat, b.lng)
  )[0];
}

// Generate 3 distinct realistic curved route alternatives between ambulance and emergency case
export function buildRoutesBetween(
  start: [number, number],
  end: [number, number]
): RouteOption[] {
  const [sLat, sLng] = start;
  const [eLat, eLng] = end;
  const dLat = eLat - sLat;
  const dLng = eLng - sLng;
  const straightKm = calculateDistanceKm(sLat, sLng, eLat, eLng);
  const baseKm = Math.max(1.2, straightKm);

  const makeCurve = (offsetLat: number, offsetLng: number, steps = 12): [number, number][] => {
    const pts: [number, number][] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const arch = Math.sin(t * Math.PI);
      pts.push([sLat + dLat * t + offsetLat * arch, sLng + dLng * t + offsetLng * arch]);
    }
    return pts;
  };

  return [
    {
      id: 'R1',
      name: 'Route 1 — Green Corridor Arterial',
      label: 'Fastest route',
      color: '#2563eb',
      distanceKm: Math.round(baseKm * 1.18 * 10) / 10,
      estimatedMinutes: Math.max(4, Math.round(baseKm * 2.1)),
      roadCondition: 'Good',
      trafficCondition: 'Clear',
      availability: 'Open',
      coordinates: makeCurve(0.004, 0.003),
    },
    {
      id: 'R2',
      name: 'Route 2 — Direct City Bypass',
      label: 'Shorter distance',
      color: '#16a34a',
      distanceKm: Math.round(baseKm * 1.05 * 10) / 10,
      estimatedMinutes: Math.max(5, Math.round(baseKm * 2.8)),
      roadCondition: 'Moderate',
      trafficCondition: 'Moderate',
      availability: 'Open',
      coordinates: makeCurve(-0.002, -0.001),
    },
    {
      id: 'R3',
      name: 'Route 3 — Outer Ring Alternative',
      label: 'Alternative route',
      color: '#f59e0b',
      distanceKm: Math.round(baseKm * 1.42 * 10) / 10,
      estimatedMinutes: Math.max(6, Math.round(baseKm * 3.1)),
      roadCondition: 'Construction Zone',
      trafficCondition: 'Heavy',
      availability: 'Partial Lane Closure',
      coordinates: makeCurve(-0.007, 0.008),
    },
  ];
}

export function generateVehiclesAlongRoute(
  route: RouteOption,
  ambulanceId: string,
  caseId: string
): SimulatedVehicle[] {
  const coords = route.coordinates;
  const indices = [2, 3, 5, 6, 8, 9, 10].filter((idx) => idx < coords.length - 1);
  return indices.map((idx, i) => ({
    id: `VEH-${route.id}-${100 + i}`,
    lat: coords[idx][0] + (i % 2 === 0 ? 0.0005 : -0.0005),
    lng: coords[idx][1] + (i % 2 === 0 ? -0.0004 : 0.0004),
    routeId: route.id,
    notificationStatus: i === indices.length - 1 ? 'Not connected' : 'Pending',
    notificationTime: null,
    ackTime: null,
    ambulanceId,
    caseId,
  }));
}

export const SIMULATED_WEATHER: WeatherInfo = {
  temperatureC: 29,
  condition: 'Partly Cloudy',
  rainProbability: 22,
  windSpeedKmh: 14,
  visibilityKm: 8.5,
  alert: 'Mild crosswinds on elevated flyovers. Normal emergency visibility.',
  source: 'Simulated',
};

export const SIMULATED_ROAD_CONDITIONS: RoadCondition[] = [
  {
    id: 'RC-1',
    segment: 'Punjagutta Junction',
    type: 'Traffic Congestion',
    severity: 'Medium',
    suggestion: 'Use Green Corridor signal override on Route 1.',
    source: 'Simulated',
  },
  {
    id: 'RC-2',
    segment: 'Abids Main Road',
    type: 'Construction Zone',
    severity: 'Low',
    suggestion: 'Slow down near metro work barricades.',
    source: 'Simulated',
  },
  {
    id: 'RC-3',
    segment: 'Tank Bund North Approach',
    type: 'Accident Alert',
    severity: 'High',
    suggestion: 'Prefer Route 2 bypass if approaching from Secunderabad.',
    source: 'Simulated',
  },
];

export const INITIAL_STATE: SATSSState = {
  hospitals: GOVERNMENT_HOSPITALS,
  ambulances: INITIAL_AMBULANCES,
  cases: INITIAL_CASES,
  vehicles: [],
  messages: [
    {
      id: 'MSG-INIT-1',
      caseId: 'SATSS-1001',
      sender: 'system',
      senderName: 'SATSS Dispatch',
      text: 'Case SATSS-1001 completed. Patient safely delivered to Gandhi Government Hospital.',
      status: 'read',
      createdAt: new Date(Date.now() - 1000 * 60 * 50).toISOString(),
    },
  ],
  systemHealth: {
    databaseConnected: true,
    mode: 'Local Real-Time Demo',
    connectedDriverSessions: 3,
    activeUserSessions: 1,
    mapService: 'Operational',
    weatherService: 'Simulated Fallback',
    notificationSim: 'Active',
    lastSyncedAt: new Date().toISOString(),
  },
};
