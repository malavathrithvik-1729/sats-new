export type CaseStatus =
  | 'NEW'
  | 'Assigned'
  | 'Route selected'
  | 'Journey started'
  | 'Approaching location'
  | 'Reached emergency location'
  | 'Patient onboard'
  | 'Hospital reached'
  | 'Completed';

export type AmbulanceStatus = 'available' | 'busy' | 'offline';

export type VehicleNotificationStatus =
  | 'Pending'
  | 'Sent'
  | 'Delivered'
  | 'Acknowledged'
  | 'Not connected';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface Hospital {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  type: 'Government General Hospital' | 'District Hospital' | 'Government Medical College' | 'Government Trauma Center';
  isGovernment: true;
  bedsAvailable: number;
  phone: string;
}

export interface Ambulance {
  id: string;
  driverName: string;
  driverPhone: string;
  status: AmbulanceStatus;
  lat: number;
  lng: number;
  assignedCaseId: string | null;
  vehicleNumber: string;
  experienceYears: number;
  rating: number;
  currentRouteId: string | null;
  etaMinutes: number | null;
}

export interface RouteOption {
  id: string;
  name: string;
  label: 'Fastest route' | 'Shorter distance' | 'Alternative route';
  color: string;
  distanceKm: number;
  estimatedMinutes: number;
  roadCondition: 'Good' | 'Moderate' | 'Construction Zone';
  trafficCondition: 'Clear' | 'Moderate' | 'Heavy';
  availability: 'Open' | 'Partial Lane Closure';
  coordinates: [number, number][];
}

export interface EmergencyCase {
  id: string;
  userLocation: string;
  lat: number;
  lng: number;
  victims: number;
  description: string;
  status: CaseStatus;
  assignedAmbulanceId: string | null;
  targetHospitalId: string | null;
  selectedRouteId: string | null;
  createdAt: string;
  updatedAt: string;
  remainingDistanceKm?: number;
  etaMinutes?: number;
}

export interface SimulatedVehicle {
  id: string;
  lat: number;
  lng: number;
  routeId: string;
  notificationStatus: VehicleNotificationStatus;
  notificationTime: string | null;
  ackTime: string | null;
  ambulanceId: string | null;
  caseId: string | null;
}

export interface TrafficLight {
  id: string;
  name: string;
  lat: number;
  lng: number;
  state: 'red' | 'green';
  routeId: string;
}

export interface ChatMessage {
  id: string;
  caseId: string;
  sender: 'user' | 'driver' | 'system';
  senderName: string;
  text: string;
  status: 'sent' | 'delivered' | 'read';
  createdAt: string;
}

export interface WeatherInfo {
  temperatureC: number;
  condition: string;
  rainProbability: number;
  windSpeedKmh: number;
  visibilityKm: number;
  alert: string;
  source: 'Simulated' | 'Live API';
}

export interface RoadCondition {
  id: string;
  segment: string;
  type: 'Traffic Congestion' | 'Road Closure' | 'Construction Zone' | 'Accident Alert';
  severity: 'Low' | 'Medium' | 'High';
  suggestion: string;
  source: 'Simulated' | 'Live API';
}

export interface SystemHealth {
  databaseConnected: boolean;
  mode: 'Supabase Realtime' | 'Local Real-Time Demo';
  connectedDriverSessions: number;
  activeUserSessions: number;
  mapService: 'Operational' | 'Degraded';
  weatherService: 'Simulated Fallback' | 'Live API';
  notificationSim: 'Active' | 'Idle';
  lastSyncedAt: string;
}

export interface SATSSState {
  hospitals: Hospital[];
  ambulances: Ambulance[];
  cases: EmergencyCase[];
  vehicles: SimulatedVehicle[];
  messages: ChatMessage[];
  systemHealth: SystemHealth;
}
