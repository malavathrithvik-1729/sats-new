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
  fitBoundsPoints?: [number, number][];
  onSelectAmbulance?: (amb: Ambulance) => void;
  onSelectVehicle?: (veh: SimulatedVehicle) => void;
  onSelectHospital?: (hosp: Hospital) => void;
  onSelectCase?: (c: EmergencyCase) => void;
  onPickLocation?: (lat: number, lng: number) => void;
}

const vehicleColorMap: Record<SimulatedVehicle['notificationStatus'], string> = {
  Pending: '#94a3b8',
  Sent: '#f59e0b',
  Delivered: '#38bdf8',
  Acknowledged: '#10b981',
  'Not connected': '#ef4444',
};

const isValidCoord = (lat: unknown, lng: unknown): lat is number =>
  typeof lat === 'number' &&
  typeof lng === 'number' &&
  Number.isFinite(lat) &&
  Number.isFinite(lng);

export const SATSSMap: React.FC<SATSSMapProps> = ({
  center = DEFAULT_CENTER,
  zoom = 14,
  height = '100%',
  hospitals = [],
  ambulances = [],
  cases = [],
  vehicles = [],
  trafficLights = [],
  routes = [],
  selectedRouteId = null,
  fitBoundsPoints,
  onSelectAmbulance,
  onSelectVehicle,
  onSelectHospital,
  onSelectCase,
  onPickLocation,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const hasFitRef = useRef<string>('');

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const initCenter: [number, number] = isValidCoord(center[0], center[1])
      ? center
      : DEFAULT_CENTER;

    const map = L.map(containerRef.current, {
      center: initCenter,
      zoom,
      zoomControl: false,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    setTimeout(() => map.invalidateSize(), 150);

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !onPickLocation) return;
    const handler = (e: L.LeafletMouseEvent) => {
      onPickLocation(e.latlng.lat, e.latlng.lng);
    };
    map.on('click', handler);
    return () => {
      map.off('click', handler);
    };
  }, [onPickLocation]);

  // Fit bounds when key changes (avoids annoying jump on every GPS tick)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !fitBoundsPoints || fitBoundsPoints.length < 2) return;
    const valid = fitBoundsPoints.filter((pt) => isValidCoord(pt[0], pt[1]));
    if (valid.length < 2) return;
    const sig = `${valid.length}-${valid[0][0].toFixed(3)}-${valid[valid.length - 1][0].toFixed(3)}`;
    if (hasFitRef.current === sig) return;
    hasFitRef.current = sig;
    map.fitBounds(L.latLngBounds(valid), { padding: [55, 55], maxZoom: 16 });
  }, [fitBoundsPoints]);

  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    // Draw routes (solid selected vs dashed unselected, matching old ambulance.html)
    routes.forEach((route) => {
      const validPts = (route.coordinates ?? []).filter(
        (pt) => Array.isArray(pt) && isValidCoord(pt[0], pt[1])
      );
      if (validPts.length < 2) return;
      const isSelected = !selectedRouteId || route.id === selectedRouteId;
      L.polyline(validPts, {
        color: route.color,
        weight: isSelected ? 6 : 3,
        opacity: isSelected ? 0.92 : 0.38,
        dashArray: isSelected ? undefined : '7, 6',
        lineCap: 'round',
        lineJoin: 'round',
      })
        .bindPopup(
          `<div style="font-size:12px;"><strong>${route.name}</strong><br/>${route.distanceKm} km · ${route.estimatedMinutes} min<br/>Traffic: ${route.trafficCondition}</div>`
        )
        .addTo(group);
    });

    // Government Hospitals (Purple/Green badge matching old hospital marker)
    hospitals.forEach((h) => {
      if (!h || !isValidCoord(h.lat, h.lng)) return;
      const icon = L.divIcon({
        className: 'custom-hosp-icon',
        html: `<div style="background:#8b5cf6;width:32px;height:32px;border-radius:50%;border:2px solid #fff;display:flex;align-items:center;justify-content:center;font-size:16px;box-shadow:0 0 14px rgba(139,92,246,0.85);">🏥</div>`,
        iconSize: [32, 32],
        iconAnchor: [16, 16],
      });
      const m = L.marker([h.lat, h.lng], { icon }).bindPopup(
        `<div style="font-size:12px;"><strong>${h.name}</strong><br/><span style="color:#10b981;font-weight:700;">Verified Government Hospital</span><br/>${h.type}<br/>${h.address}<br/>Beds: ${h.bedsAvailable}</div>`
      );
      if (onSelectHospital) m.on('click', () => onSelectHospital(h));
      m.addTo(group);
    });

    // Emergency Cases (Pulsing Red Location Pin)
    cases.forEach((c) => {
      if (!c || c.status === 'Completed' || !isValidCoord(c.lat, c.lng)) return;
      const icon = L.divIcon({
        className: 'custom-case-icon',
        html: `<div style="position:relative;width:36px;height:36px;display:flex;align-items:center;justify-content:center;">
          <div class="emergency-pulse-ring" style="position:absolute;width:30px;height:30px;border-radius:9999px;background:rgba(239,68,68,0.6);"></div>
          <div style="position:relative;background:#ef4444;width:30px;height:30px;border-radius:50%;border:3px solid #fff;display:flex;align-items:center;justify-content:center;box-shadow:0 0 16px #ef4444;font-size:14px;">📍</div>
        </div>`,
        iconSize: [36, 36],
        iconAnchor: [18, 18],
      });
      const m = L.marker([c.lat, c.lng], { icon }).bindPopup(
        `<div style="font-size:12px;"><strong style="color:#ef4444;">${c.id}</strong><br/>${c.userLocation}<br/>Victims: ${c.victims}<br/>Status: <strong>${c.status}</strong></div>`
      );
      if (onSelectCase) m.on('click', () => onSelectCase(c));
      m.addTo(group);
    });

    // Ambulances (Old Team Lifeline glowing 🚑 circle: green = available, amber/orange = busy)
    ambulances.forEach((a) => {
      if (!a || !isValidCoord(a.lat, a.lng)) return;
      const statusSafe = (a.status ?? 'offline').toLowerCase();
      const ringColor =
        statusSafe === 'available' ? '#10b981' : statusSafe === 'busy' ? '#f59e0b' : '#64748b';
      const icon = L.divIcon({
        className: 'custom-amb-icon',
        html: `<div style="background:${ringColor};width:34px;height:34px;border-radius:50%;border:2px solid #fff;display:flex;align-items:center;justify-content:center;font-size:18px;box-shadow:0 0 16px ${ringColor};">🚑</div>`,
        iconSize: [34, 34],
        iconAnchor: [17, 17],
      });
      const m = L.marker([a.lat, a.lng], { icon, zIndexOffset: 1000 }).bindPopup(
        `<div style="font-size:12px;"><strong>${a.id}</strong> (${statusSafe.toUpperCase()})<br/>Driver: ${a.driverName}<br/>${a.vehicleNumber}</div>`
      );
      if (onSelectAmbulance) m.on('click', () => onSelectAmbulance(a));
      m.addTo(group);
    });

    // Simulated Connected Vehicle Dots
    vehicles.forEach((v) => {
      if (!v || !isValidCoord(v.lat, v.lng)) return;
      const color = vehicleColorMap[v.notificationStatus] ?? '#94a3b8';
      const icon = L.divIcon({
        className: 'custom-veh-icon',
        html: `<div style="width:11px;height:11px;border-radius:9999px;background:${color};border:2px solid #fff;box-shadow:0 0 6px ${color};"></div>`,
        iconSize: [11, 11],
        iconAnchor: [5, 5],
      });
      const m = L.marker([v.lat, v.lng], { icon }).bindPopup(
        `<div style="font-size:12px;"><strong>${v.id}</strong> (Simulated Vehicle)<br/>Status: <strong>${v.notificationStatus}</strong><br/>Case: ${v.caseId ?? '—'}<br/>Ambulance: ${v.ambulanceId ?? '—'}</div>`
      );
      if (onSelectVehicle) m.on('click', () => onSelectVehicle(v));
      m.addTo(group);
    });

    // Traffic Lights (exact 3-bulb vertical signal box from old ambulance.html)
    trafficLights.forEach((sig) => {
      if (!sig || !isValidCoord(sig.lat, sig.lng)) return;
      const isGreen = sig.state === 'green';
      const r = isGreen ? 'rgba(239,68,68,0.18)' : '#ef4444';
      const g = isGreen ? '#10b981' : 'rgba(16,185,129,0.18)';
      const border = isGreen ? '#10b981' : '#ef4444';
      const glow = isGreen ? '0 0 14px #10b981' : '0 0 8px rgba(239,68,68,0.7)';
      const icon = L.divIcon({
        className: 'custom-signal-icon',
        html: `<div style="background:#040a14;border:1.5px solid ${border};border-radius:8px;padding:3px 4px;display:flex;flex-direction:column;gap:3px;align-items:center;box-shadow:${glow};">
          <div style="width:9px;height:9px;border-radius:50%;background:${r};"></div>
          <div style="width:9px;height:9px;border-radius:50%;background:rgba(245,158,11,0.15);"></div>
          <div style="width:9px;height:9px;border-radius:50%;background:${g};"></div>
        </div>`,
        iconSize: [20, 40],
        iconAnchor: [10, 20],
      });
      L.marker([sig.lat, sig.lng], { icon, zIndexOffset: 500 })
        .bindPopup(
          `<div style="font-size:12px;"><strong>${sig.name}</strong><br/>Status: <strong style="color:${
            isGreen ? '#10b981' : '#ef4444'
          };">${isGreen ? '🟢 GREEN — Priority Corridor' : '🔴 RED — Normal Cycle'}</strong></div>`
        )
        .addTo(group);
    });
  }, [
    hospitals,
    ambulances,
    cases,
    vehicles,
    trafficLights,
    routes,
    selectedRouteId,
    onSelectAmbulance,
    onSelectVehicle,
    onSelectHospital,
    onSelectCase,
  ]);

  return (
    <div
      ref={containerRef}
      style={{ height, width: '100%' }}
      className="overflow-hidden"
    />
  );
};
