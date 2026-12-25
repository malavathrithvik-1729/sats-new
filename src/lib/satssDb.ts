import type {
  Ambulance,
  CaseStatus,
  ChatMessage,
  EmergencyCase,
  Hospital,
  SimulatedVehicle,
  VehicleNotificationStatus,
} from '../types/satss';

export function mapHospitalRow(r: any): Hospital {
  return {
    id: r.id,
    name: r.name,
    address: r.address,
    lat: Number(r.lat),
    lng: Number(r.lng),
    type: r.type,
    isGovernment: true,
    bedsAvailable: Number(r.beds_available ?? 0),
    phone: r.phone ?? '',
  };
}

export function mapAmbulanceRow(r: any): Ambulance {
  return {
    id: r.id,
    driverName: r.driver_name,
    driverPhone: r.driver_phone,
    status: (r.status ?? 'offline') as Ambulance['status'],
    lat: Number(r.lat),
    lng: Number(r.lng),
    assignedCaseId: r.assigned_case_id ?? null,
    vehicleNumber: r.vehicle_number,
    experienceYears: Number(r.experience_years ?? 5),
    rating: Number(r.rating ?? 4.8),
    currentRouteId: r.current_route_id ?? null,
    etaMinutes: r.eta_minutes ?? null,
  };
}

export function mapCaseRow(r: any): EmergencyCase {
  return {
    id: r.id,
    userLocation: r.user_location,
    lat: Number(r.lat),
    lng: Number(r.lng),
    victims: Number(r.victims ?? 1),
    description: r.description,
    status: r.status as CaseStatus,
    assignedAmbulanceId: r.assigned_ambulance_id ?? null,
    targetHospitalId: r.target_hospital_id ?? null,
    selectedRouteId: r.selected_route_id ?? null,
    createdAt: r.created_at,
    updatedAt: r.updated_at ?? r.created_at,
    remainingDistanceKm:
      r.remaining_distance_km !== null && r.remaining_distance_km !== undefined
        ? Number(r.remaining_distance_km)
        : undefined,
    etaMinutes:
      r.eta_minutes !== null && r.eta_minutes !== undefined
        ? Number(r.eta_minutes)
        : undefined,
  };
}

export function mapVehicleRow(r: any): SimulatedVehicle {
  return {
    id: r.id,
    lat: Number(r.lat),
    lng: Number(r.lng),
    routeId: r.route_id ?? '',
    notificationStatus: r.notification_status as VehicleNotificationStatus,
    notificationTime: r.notification_time ?? null,
    ackTime: r.ack_time ?? null,
    ambulanceId: r.ambulance_id ?? null,
    caseId: r.case_id ?? null,
  };
}

export function mapMessageRow(r: any): ChatMessage {
  return {
    id: r.id,
    caseId: r.case_id,
    sender: r.sender,
    senderName: r.sender_name,
    text: r.text,
    status: r.status ?? 'delivered',
    createdAt: r.created_at,
  };
}

export function upsertById<T extends { id: string }>(list: T[], item: T): T[] {
  const idx = list.findIndex((x) => x.id === item.id);
  if (idx === -1) return [...list, item];
  const next = list.slice();
  next[idx] = item;
  return next;
}

export function removeById<T extends { id: string }>(list: T[], id: string): T[] {
  return list.filter((x) => x.id !== id);
}
