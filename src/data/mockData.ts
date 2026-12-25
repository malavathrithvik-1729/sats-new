import type {
  Ambulance,
  EmergencyCase,
  Hospital,
  RoadCondition,
  RouteOption,
  SATSSState,
  SimulatedVehicle,
  TrafficLight,
  WeatherInfo,
} from '../types/satss';

// Center: Kamareddy, Telangana, India
export const DEFAULT_CENTER: [number, number] = [18.3228, 78.3375];

// EXACT 2 GOVERNMENT HOSPITALS — KAMAREDDY, TELANGANA
export const GOVERNMENT_HOSPITALS: Hospital[] = [
  {
    id: 'GOV-H01',
    name: 'Government Area Hospital, Kamareddy',
    address: 'Kamareddy Town, Telangana 503111',
    lat: 18.32278280254398,
    lng: 78.3374715842639,
    type: 'Government General Hospital',
    isGovernment: true,
    bedsAvailable: 48,
    phone: '08468-220108',
  },
  {
    id: 'GOV-H02',
    name: 'Government Medical College, Kamareddy',
    address: 'Adloor, Kamareddy, Telangana 503111',
    lat: 18.333859703137854,
    lng: 78.35327189676102,
    type: 'Government Medical College',
    isGovernment: true,
    bedsAvailable: 60,
    phone: '08468-220200',
  },
];

// EXACT 3 AMBULANCES — KAMAREDDY, TELANGANA
export const INITIAL_AMBULANCES: Ambulance[] = [
  {
    id: 'AMB-101',
    driverName: 'Rajesh Kumar',
    driverPhone: '+91 98480 11201',
    status: 'available',
    lat: 18.322590167570482,
    lng: 78.32572999587136,
    assignedCaseId: null,
    vehicleNumber: 'TS-16-EG-1081',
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
    lat: 18.32885259008248,
    lng: 78.34047229433035,
    assignedCaseId: null,
    vehicleNumber: 'TS-16-EG-1082',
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
    lat: 18.315008634734404,
    lng: 78.33676068756857,
    assignedCaseId: null,
    vehicleNumber: 'TS-16-EG-1083',
    experienceYears: 9,
    rating: 4.9,
    currentRouteId: null,
    etaMinutes: null,
  },
];

export const INITIAL_CASES: EmergencyCase[] = [
  {
    id: 'SATSS-1001',
    userLocation: 'Kamareddy Bus Stand Circle, NH-44 Approach',
    lat: 18.3219,
    lng: 78.3426,
    victims: 1,
    description: 'Minor two-wheeler skid near Bus Stand junction; rider conscious.',
    status: 'Completed',
    assignedAmbulanceId: 'AMB-102',
    targetHospitalId: 'GOV-H01',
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
  if (coords.length < 3) return [];
  const count = Math.min(7, Math.max(3, Math.floor(coords.length / 4)));
  const vehicles: SimulatedVehicle[] = [];
  for (let i = 0; i < count; i++) {
    const idx = Math.floor(((i + 1) / (count + 1)) * (coords.length - 1));
    vehicles.push({
      id: `VEH-${route.id}-${100 + i}`,
      lat: coords[idx][0] + (i % 2 === 0 ? 0.00025 : -0.00025),
      lng: coords[idx][1] + (i % 2 === 0 ? -0.0002 : 0.0002),
      routeId: route.id,
      notificationStatus: i === count - 1 ? 'Not connected' : 'Pending',
      notificationTime: null,
      ackTime: null,
      ambulanceId,
      caseId,
    });
  }
  return vehicles;
}

const SIGNAL_NAMES = [
  'Market Junction Signal',
  'Bus Stand Signal',
  'NH-44 Circle Signal',
  'Collectorate Rd Signal',
  'Nizamsagar Rd Signal',
];

export function generateTrafficLightsAlongRoute(route: RouteOption): TrafficLight[] {
  const coords = route.coordinates;
  if (coords.length < 3) return [];
  const positions = [0.25, 0.52, 0.78];
  return positions.map((frac, idx) => {
    const ptIdx = Math.min(coords.length - 2, Math.max(1, Math.floor(frac * (coords.length - 1))));
    return {
      id: `SIG-${route.id}-${idx + 1}`,
      name: SIGNAL_NAMES[idx % SIGNAL_NAMES.length],
      lat: coords[ptIdx][0],
      lng: coords[ptIdx][1],
      state: 'red',
      routeId: route.id,
    };
  });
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
    segment: 'Kamareddy Bus Stand Circle',
    type: 'Traffic Congestion',
    severity: 'Medium',
    suggestion: 'Use Green Corridor signal override on Route 1 via Nizamsagar Road.',
    source: 'Simulated',
  },
  {
    id: 'RC-2',
    segment: 'Devunipally Main Road',
    type: 'Construction Zone',
    severity: 'Low',
    suggestion: 'Slow down near drainage work near Government General Hospital approach.',
    source: 'Simulated',
  },
  {
    id: 'RC-3',
    segment: 'NH-44 Kamareddy Bypass Junction',
    type: 'Accident Alert',
    severity: 'High',
    suggestion: 'Prefer Route 2 town bypass if approaching from Adloor or Collectorate Rd.',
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
      text: 'Case SATSS-1001 completed. Patient safely delivered to Government General Hospital, Kamareddy.',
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
