import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import type {
  Ambulance,
  EmergencyCase,
  Hospital,
  RouteOption,
  SimulatedVehicle,
  TrafficLight,
} from '../types/satss';
import { DEFAULT_CENTER } from '../data/mockData';

interface SATSSMapProps {
  center?: [number, number];
  zoom?: number;
  height?: string;
  hospitals?: Hospital[];
  ambulances?: Ambulance[];
  cases?: EmergencyCase[];
  vehicles?: SimulatedVehicle[];
  trafficLights?: TrafficLight[];
  routes?: RouteOption[];
  selectedRouteId?: string | null;
  onSelectAmbulance?: (amb: Ambulance) => void;
  onSelectVehicle?: (veh: SimulatedVehicle) => void;
  onSelectHospital?: (hosp: Hospital) => void;
  onSelectCase?: (c: EmergencyCase) => void;
  onPickLocation?: (lat: number, lng: number) => void;
}

const vehicleColorMap: Record<SimulatedVehicle['notificationStatus'], string> = {
  Pending: '#94a3b8',
  Sent: '#f59e0b',
  Delivered: '#3b82f6',
  Acknowledged: '#22c55e',
  'Not connected': '#ef4444',
};

export const SATSSMap: React.FC<SATSSMapProps> = ({
  center = DEFAULT_CENTER,
  zoom = 13,
  height = '420px',
  hospitals = [],
  ambulances = [],
  cases = [],
  vehicles = [],
  trafficLights = [],
  routes = [],
  selectedRouteId = null,
  onSelectAmbulance,
  onSelectVehicle,
  onSelectHospital,
  onSelectCase,
  onPickLocation,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center,
      zoom,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!onPickLocation) return;
    const handler = (e: L.LeafletMouseEvent) => {
      onPickLocation(e.latlng.lat, e.latlng.lng);
    };
    map.on('click', handler);
    return () => {
      map.off('click', handler);
    };
  }, [onPickLocation]);

  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    const isValidCoord = (lat: unknown, lng: unknown): lat is number =>
      typeof lat === 'number' &&
      typeof lng === 'number' &&
      Number.isFinite(lat) &&
      Number.isFinite(lng);

    // Draw routes
    routes.forEach((route) => {
      const validPts = (route.coordinates ?? []).filter(
        (pt) => Array.isArray(pt) && isValidCoord(pt[0], pt[1])
      );
      if (validPts.length < 2) return;
      const isSelected = !selectedRouteId || route.id === selectedRouteId;
      L.polyline(validPts, {
        color: route.color,
        weight: isSelected ? 6 : 3,
        opacity: isSelected ? 0.9 : 0.4,
        dashArray: route.id === 'R3' ? '8,8' : undefined,
      })
        .bindPopup(
          `<div style="font-size:12px;"><strong>${route.name}</strong><br/>${route.distanceKm} km · ${route.estimatedMinutes} min<br/>Traffic: ${route.trafficCondition}</div>`
        )
        .addTo(group);
    });

    // Government Hospitals (Green)
    hospitals.forEach((h) => {
      if (!h || !isValidCoord(h.lat, h.lng)) return;
      const icon = L.divIcon({
        className: 'custom-hosp-icon',
        html: `<div style="width:28px;height:28px;border-radius:8px;background:#16a34a;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;color:#fff;font-weight:bold;font-size:14px;">H</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });
      const m = L.marker([h.lat, h.lng], { icon }).bindPopup(
        `<div style="font-size:12px;"><strong>${h.name}</strong><br/><span style="color:#16a34a;font-weight:600;">Government Hospital</span><br/>${h.type}<br/>${h.address}<br/>Beds: ${h.bedsAvailable}</div>`
      );
      if (onSelectHospital) m.on('click', () => onSelectHospital(h));
      m.addTo(group);
    });

    // Ambulances (Blue = available, Orange = busy, Slate = offline)
    ambulances.forEach((a) => {
      if (!a || !isValidCoord(a.lat, a.lng)) return;
      const bg =
        a.status === 'available' ? '#2563eb' : a.status === 'busy' ? '#f97316' : '#64748b';
      const icon = L.divIcon({
        className: 'custom-amb-icon',
        html: `<div style="width:28px;height:28px;border-radius:9999px;background:${bg};border:2.5px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;color:#fff;font-weight:800;font-size:10px;">108</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });
      const m = L.marker([a.lat, a.lng], { icon }).bindPopup(
        `<div style="font-size:12px;"><strong>${a.id}</strong> (${(a.status ?? 'offline').toUpperCase()})<br/>Driver: ${a.driverName}<br/>${a.vehicleNumber}</div>`
      );
      if (onSelectAmbulance) m.on('click', () => onSelectAmbulance(a));
      m.addTo(group);
    });

    // Emergency Cases (Red pulsing)
    cases.forEach((c) => {
      if (!c || c.status === 'Completed' || !isValidCoord(c.lat, c.lng)) return;
      const icon = L.divIcon({
        className: 'custom-case-icon',
        html: `<div style="position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;">
          <div class="emergency-pulse-ring" style="position:absolute;width:24px;height:24px;border-radius:9999px;background:#ef4444;"></div>
          <div style="position:relative;width:16px;height:16px;border-radius:9999px;background:#dc2626;border:2.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.4);"></div>
        </div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });
      const m = L.marker([c.lat, c.lng], { icon }).bindPopup(
        `<div style="font-size:12px;"><strong style="color:#dc2626;">${c.id}</strong><br/>${c.userLocation}<br/>Victims: ${c.victims}<br/>Status: ${c.status}</div>`
      );
      if (onSelectCase) m.on('click', () => onSelectCase(c));
      m.addTo(group);
    });

    // Simulated Connected Vehicle Dots
    vehicles.forEach((v) => {
      if (!v || !isValidCoord(v.lat, v.lng)) return;
      const color = vehicleColorMap[v.notificationStatus] ?? '#94a3b8';
      const icon = L.divIcon({
        className: 'custom-veh-icon',
        html: `<div style="width:12px;height:12px;border-radius:9999px;background:${color};border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,0.4);"></div>`,
        iconSize: [12, 12],
        iconAnchor: [6, 6],
      });
      const m = L.marker([v.lat, v.lng], { icon }).bindPopup(
        `<div style="font-size:12px;"><strong>${v.id}</strong> (Simulated Vehicle)<br/>Status: <strong>${v.notificationStatus}</strong><br/>Case: ${v.caseId ?? '—'}<br/>Ambulance: ${v.ambulanceId ?? '—'}</div>`
      );
      if (onSelectVehicle) m.on('click', () => onSelectVehicle(v));
      m.addTo(group);
    });

    // Traffic Lights (Red / Green auto-corridor signal)
    trafficLights.forEach((sig) => {
      if (!sig || !isValidCoord(sig.lat, sig.lng)) return;
      const isGreen = sig.state === 'green';
      const icon = L.divIcon({
        className: 'custom-signal-icon',
        html: `<div style="width:16px;height:30px;border-radius:6px;background:#0f172a;border:2px solid ${
          isGreen ? '#22c55e' : '#ef4444'
        };box-shadow:0 0 ${isGreen ? '12px rgba(34,197,94,0.9)' : '6px rgba(239,68,68,0.5)'};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;padding:2px;">
          <div style="width:7px;height:7px;border-radius:9999px;background:${isGreen ? '#334155' : '#ef4444'};"></div>
          <div style="width:7px;height:7px;border-radius:9999px;background:#334155;"></div>
          <div style="width:7px;height:7px;border-radius:9999px;background:${isGreen ? '#22c55e' : '#334155'};"></div>
        </div>`,
        iconSize: [16, 30],
        iconAnchor: [8, 15],
      });
      L.marker([sig.lat, sig.lng], { icon })
        .bindPopup(
          `<div style="font-size:12px;"><strong>${sig.name}</strong><br/>Status: <strong style="color:${
            isGreen ? '#16a34a' : '#dc2626'
          };">${sig.state.toUpperCase()}</strong></div>`
        )
        .addTo(group);
    });
  }, [hospitals, ambulances, cases, vehicles, trafficLights, routes, selectedRouteId, onSelectAmbulance, onSelectVehicle, onSelectHospital, onSelectCase]);

  return (
    <div
      ref={containerRef}
      style={{ height, width: '100%' }}
      className="rounded-xl overflow-hidden border border-slate-200/80 shadow-inner"
    />
  );
};
