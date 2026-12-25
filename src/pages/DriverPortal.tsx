import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Ambulance as AmbulanceIcon,
  ArrowLeft,
  CloudSun,
  Navigation,
  Play,
  AlertTriangle,
  CheckCircle2,
  MapPin,
  Users,
  Clock,
  Wind,
  Eye,
  Droplets,
  Radio,
} from 'lucide-react';
import { useSATSS } from '../context/SATSSContext';
import type { CaseStatus, RouteOption, TrafficLight } from '../types/satss';
import {
  calculateDistanceKm,
  generateTrafficLightsAlongRoute,
  getNearestGovernmentHospital,
  SIMULATED_ROAD_CONDITIONS,
  SIMULATED_WEATHER,
} from '../data/mockData';
import { fetchOSRMRoutes } from '../lib/osrmRouting';
import { SATSSMap } from '../components/SATSSMap';
import { CaseChatPanel } from '../components/CaseChatPanel';

const JOURNEY_STEPS: CaseStatus[] = [
  'Approaching location',
  'Reached emergency location',
  'Patient onboard',
  'Hospital reached',
  'Completed',
];

export const DriverPortal: React.FC = () => {
  const {
    state,
    acceptCase,
    selectRoute,
    startJourney,
    updateAmbulancePosition,
    updateCaseStatus,
    updateVehicleNotification,
    getRoutesForCase,
  } = useSATSS();

  const [selectedAmbId, setSelectedAmbId] = useState('AMB-101');
  const [activeCaseId, setActiveCaseId] = useState<string | null>(null);
  const [selectedRoute, setSelectedRoute] = useState<RouteOption | null>(null);
  const [isSimulating, setIsSimulating] = useState(false);
  const [routeOptions, setRouteOptions] = useState<RouteOption[]>([]);
  const [trafficLights, setTrafficLights] = useState<TrafficLight[]>([]);
  const [activeSignalMsg, setActiveSignalMsg] = useState<string>('Standby');
  const [showWeatherModal, setShowWeatherModal] = useState(false);
  const [isReturnLeg, setIsReturnLeg] = useState(false);
  const [vehicleTick, setVehicleTick] = useState(0);

  const animTimerRef = useRef<number | null>(null);
  const notifTimersRef = useRef<number[]>([]);

  const currentAmb =
    state.ambulances.find((a) => a.id === selectedAmbId) ?? state.ambulances[0];

  const availableRequests = state.cases.filter((c) => c.status === 'NEW');
  const myAssignedCases = state.cases.filter(
    (c) => c.assignedAmbulanceId === currentAmb.id && c.status !== 'Completed'
  );
  const activeCase =
    (activeCaseId ? state.cases.find((c) => c.id === activeCaseId) : null) ??
    myAssignedCases[0] ??
    null;

  // Fetch real road-snapped routes from Open Source Routing Machine (OSRM)
  useEffect(() => {
    if (!activeCase) {
      setRouteOptions([]);
      setTrafficLights([]);
      return;
    }
    let cancelled = false;
    fetchOSRMRoutes([currentAmb.lat, currentAmb.lng], [activeCase.lat, activeCase.lng]).then(
      (routes) => {
        if (!cancelled) setRouteOptions(routes);
      }
    );
    return () => {
      cancelled = true;
    };
  }, [activeCase?.id, currentAmb.id]);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (animTimerRef.current) window.clearInterval(animTimerRef.current);
      notifTimersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const handleAccept = (caseId: string) => {
    acceptCase(caseId, currentAmb.id);
    setActiveCaseId(caseId);
    setSelectedRoute(null);
  };

  const handleStartReturnToHospital = async () => {
    if (!activeCase) return;
    const hospital = getNearestGovernmentHospital(activeCase.lat, activeCase.lng);
    setIsReturnLeg(true);
    setSelectedRoute(null);
    setActiveSignalMsg(`Calculating road routes to ${hospital.name}...`);
    updateCaseStatus(activeCase.id, 'Patient onboard');
    const hospRoutes = await fetchOSRMRoutes(
      [currentAmb.lat, currentAmb.lng],
      [hospital.lat, hospital.lng]
    );
    setRouteOptions(hospRoutes);
    if (hospRoutes[0]) {
      setSelectedRoute(hospRoutes[0]);
      setTrafficLights(generateTrafficLightsAlongRoute(hospRoutes[0]));
      setActiveSignalMsg(`Return route ready to ${hospital.name}`);
    }
  };
  const handleSelectRoute = (route: RouteOption) => {
    if (!activeCase) return;
    setSelectedRoute(route);
    const sigs = generateTrafficLightsAlongRoute(route);
    setTrafficLights(sigs);
    setActiveSignalMsg(`${sigs.length} signals on route — waiting to start`);
    selectRoute(activeCase.id, currentAmb.id, route);
  };

  const handleStartJourney = () => {
    if (!activeCase || !selectedRoute) return;
    startJourney(activeCase.id, currentAmb.id, selectedRoute);
    setIsSimulating(true);

    // Progressive simulated vehicle notification delivery & acknowledgement
    const caseVehicles = state.vehicles.filter(
      (v) => v.caseId === activeCase.id && v.notificationStatus !== 'Not connected'
    );
    caseVehicles.forEach((v, idx) => {
      const t1 = window.setTimeout(() => {
        updateVehicleNotification(v.id, 'Delivered');
      }, 1500 + idx * 900);
      const t2 = window.setTimeout(() => {
        updateVehicleNotification(v.id, 'Acknowledged');
      }, 3200 + idx * 1100);
      notifTimersRef.current.push(t1, t2);
    });

    // Animate ambulance along selected route coordinates
    const coords = selectedRoute.coordinates;
    let stepIdx = 0;
    if (animTimerRef.current) window.clearInterval(animTimerRef.current);

    animTimerRef.current = window.setInterval(() => {
      stepIdx += 1;
      if (stepIdx >= coords.length) {
        if (animTimerRef.current) window.clearInterval(animTimerRef.current);
        setIsSimulating(false);
        // Reset all signals back to RED after crossing
        setTrafficLights((prev) => prev.map((s) => ({ ...s, state: 'red' })));
        setActiveSignalMsg(
          isReturnLeg
            ? 'Arrived at Government Hospital — signals restored to normal'
            : 'Arrived at emergency scene — signals restored to normal'
        );
        updateCaseStatus(
          activeCase.id,
          isReturnLeg ? 'Hospital reached' : 'Reached emergency location'
        );
        return;
      }
      const [lat, lng] = coords[stepIdx];
      const progress = stepIdx / (coords.length - 1);
      const remainingKm = Math.max(
        0,
        Math.round(selectedRoute.distanceKm * (1 - progress) * 10) / 10
      );
      const etaMin = Math.max(1, Math.round(selectedRoute.estimatedMinutes * (1 - progress)));
      const nextStatus: CaseStatus | undefined = isReturnLeg
        ? 'Patient onboard'
        : progress > 0.65
          ? 'Approaching location'
          : undefined;

      // Advance moving vehicle dots tick
      setVehicleTick((t) => t + 1);

      // Auto-turn traffic lights GREEN within 250m and back to RED once crossed
      setTrafficLights((prev) => {
        let nearestMsg = '';
        const updated = prev.map((sig) => {
          const dKm = calculateDistanceKm(lat, lng, sig.lat, sig.lng);
          if (dKm <= 0.25) {
            if (!nearestMsg) {
              nearestMsg = `${sig.name} — GREEN (${Math.round(dKm * 1000)}m)`;
            }
            return { ...sig, state: 'green' as const };
          }
          // Ambulance has moved away / crossed signal -> turn back to RED
          return { ...sig, state: 'red' as const };
        });
        setActiveSignalMsg(nearestMsg || 'All signals normal (RED) — clearing corridor ahead');
        return updated;
      });

      updateAmbulancePosition(
        activeCase.id,
        currentAmb.id,
        lat,
        lng,
        remainingKm,
        etaMin,
        nextStatus
      );
    }, 1600);
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 pb-16">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="p-2 rounded-xl hover:bg-slate-100 text-slate-600 transition"
              title="Back to Launcher"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1 className="font-bold text-base text-slate-900 flex items-center gap-2">
                <AmbulanceIcon className="w-5 h-5 text-blue-600" />
                SATSS Ambulance Driver Portal
              </h1>
              <p className="text-[11px] text-slate-500">
                {currentAmb.id} · {currentAmb.driverName} · {currentAmb.vehicleNumber}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowWeatherModal((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg bg-sky-50 text-sky-700 border border-sky-200 hover:bg-sky-100 cursor-pointer"
            >
              <CloudSun className="w-3.5 h-3.5" /> {SIMULATED_WEATHER.temperatureC}°C
            </button>
            <select
              value={selectedAmbId}
              onChange={(e) => setSelectedAmbId(e.target.value)}
              className="text-xs font-medium bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5"
            >
              {state.ambulances.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.id} — {a.driverName} ({a.status})
                </option>
              ))}
            </select>
            <Link
              to="/user"
              className="text-xs font-medium px-2.5 py-1.5 rounded-lg bg-red-600 text-white hover:bg-red-700"
            >
              User
            </Link>
            <Link
              to="/admin"
              className="text-xs font-medium px-2.5 py-1.5 rounded-lg bg-slate-900 text-white hover:bg-slate-800"
            >
              Admin
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-5 py-6 space-y-6">
        {/* Top Row: Driver KPIs + New Requests */}
        <div className="grid lg:grid-cols-3 gap-6">
          {/* Driver Card */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-blue-600">
                Driver Profile
              </span>
              <span
                className={`text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full ${
                  currentAmb.status === 'available'
                    ? 'bg-emerald-100 text-emerald-700'
                    : currentAmb.status === 'busy'
                      ? 'bg-orange-100 text-orange-700'
                      : 'bg-slate-200 text-slate-600'
                }`}
              >
                {currentAmb.status}
              </span>
            </div>
            <div>
              <div className="text-lg font-bold">{currentAmb.driverName}</div>
              <div className="text-xs text-slate-500">
                {currentAmb.id} · {currentAmb.vehicleNumber}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-3 rounded-xl border border-slate-100">
              <div>
                <div className="text-slate-400">Experience</div>
                <div className="font-semibold">{currentAmb.experienceYears} years</div>
              </div>
              <div>
                <div className="text-slate-400">Rating</div>
                <div className="font-semibold">{currentAmb.rating} / 5.0</div>
              </div>
              <div className="col-span-2 pt-1 border-t border-slate-200 font-mono text-[11px] text-slate-600">
                GPS: {currentAmb.lat.toFixed(4)}, {currentAmb.lng.toFixed(4)}
              </div>
            </div>
          </div>

          {/* Incoming Emergency Requests */}
          <div className="lg:col-span-2 bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-bold text-sm flex items-center gap-2 text-red-600">
                <Radio className="w-4 h-4 animate-subtle-ping" />
                Incoming Emergency Requests ({availableRequests.length})
              </h2>
              <span className="text-[11px] text-slate-400">Real-time feed from /user</span>
            </div>

            {availableRequests.length === 0 ? (
              <div className="text-xs text-slate-400 bg-slate-50 rounded-xl p-6 text-center border border-dashed border-slate-200">
                No new unassigned requests. Dial 108 in the <strong>/user</strong> portal to create a live emergency case.
              </div>
            ) : (
              <div className="space-y-2.5">
                {availableRequests.map((c) => {
                  const dist = calculateDistanceKm(currentAmb.lat, currentAmb.lng, c.lat, c.lng);
                  return (
                    <div
                      key={c.id}
                      className="p-3.5 rounded-xl bg-red-50/60 border border-red-200 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-red-700">{c.id}</span>
                          <span className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                            <Users className="w-3 h-3" /> {c.victims} victim(s)
                          </span>
                          <span className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3" /> {dist} km away
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-slate-800">{c.userLocation}</div>
                        <div className="text-[11px] text-slate-600">{c.description}</div>
                      </div>
                      <button
                        onClick={() => handleAccept(c.id)}
                        className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow cursor-pointer"
                      >
                        ACCEPT CASE
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Active Case Navigation, Route Alternatives & Chat */}
        {activeCase && (
          <div className="grid lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-4">
              <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h2 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                      <Navigation className="w-4 h-4 text-blue-600" />
                      Active Case: {activeCase.id} — {activeCase.status}
                    </h2>
                    <p className="text-[11px] text-slate-500">{activeCase.userLocation}</p>
                  </div>
                  {activeCase.etaMinutes && (
                    <span className="inline-flex items-center gap-1 text-xs font-bold px-3 py-1 rounded-full bg-blue-100 text-blue-700">
                      <Clock className="w-3.5 h-3.5" />
                      {activeCase.remainingDistanceKm ?? 0} km · {activeCase.etaMinutes} min ETA
                    </span>
                  )}
                </div>

                <SATSSMap
                  center={[activeCase.lat, activeCase.lng]}
                  zoom={13}
                  height="380px"
                  hospitals={state.hospitals}
                  ambulances={[currentAmb]}
                  cases={[activeCase]}
                  routes={routeOptions}
                  selectedRouteId={selectedRoute?.id ?? activeCase.selectedRouteId}
                  vehicles={state.vehicles
                    .filter((v) => v.caseId === activeCase.id)
                    .map((v, i) => ({
                      ...v,
                      lat: v.lat + Math.sin((vehicleTick + i) * 0.45) * 0.00018,
                      lng: v.lng + Math.cos((vehicleTick + i) * 0.45) * 0.00018,
                    }))}
                  trafficLights={trafficLights}
                />
                <div className="mt-2.5 flex items-center justify-between text-xs px-3 py-2 rounded-xl bg-slate-900 text-emerald-400 font-medium">
                  <span>Signal Corridor: {activeSignalMsg}</span>
                  <span className="text-slate-400">{trafficLights.filter((s) => s.state === 'green').length}/{trafficLights.length} GREEN</span>
                </div>
              </div>

              {/* 3 Route Options */}
              <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                  <h3 className="font-bold text-sm">
                    {isReturnLeg ? 'Return Route to Government Hospital' : 'Select Alternative Route'}
                  </h3>
                  <div className="flex items-center gap-2">
                    {!isReturnLeg &&
                      (activeCase.status === 'Reached emergency location' ||
                        activeCase.status === 'Patient onboard') && (
                        <button
                          onClick={handleStartReturnToHospital}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-700 text-white shadow cursor-pointer"
                        >
                          <Navigation className="w-3.5 h-3.5" /> Return to Hospital
                        </button>
                      )}
                    {activeCase.status === 'Hospital reached' && (
                      <button
                        onClick={() => {
                          setIsReturnLeg(false);
                          setSelectedRoute(null);
                          setTrafficLights([]);
                          updateCaseStatus(activeCase.id, 'Completed');
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Complete &amp; Return to Base
                      </button>
                    )}
                    <button
                    onClick={handleStartJourney}
                    disabled={!selectedRoute || isSimulating}
                    className={`inline-flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                      !selectedRoute || isSimulating
                        ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow'
                    }`}
                  >
                    <Play className="w-4 h-4" />
                    {isSimulating ? 'JOURNEY IN PROGRESS...' : isReturnLeg ? 'START HOSPITAL JOURNEY' : 'START JOURNEY'}
                  </button>
                  </div>
                </div>

                <div className="grid md:grid-cols-3 gap-3">
                  {routeOptions.map((r) => {
                    const isPicked = selectedRoute?.id === r.id;
                    return (
                      <button
                        key={r.id}
                        onClick={() => handleSelectRoute(r)}
                        className={`text-left p-3.5 rounded-xl border-2 transition cursor-pointer ${
                          isPicked
                            ? 'border-blue-600 bg-blue-50/50 shadow-sm'
                            : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div className="flex items-center gap-2 mb-1">
                          <span
                            className="w-3 h-3 rounded-full"
                            style={{ backgroundColor: r.color }}
                          />
                          <span className="text-xs font-bold text-slate-900">{r.label}</span>
                        </div>
                        <div className="text-[11px] font-medium text-slate-700 mb-2">{r.name}</div>
                        <div className="text-[11px] text-slate-600 space-y-0.5">
                          <div>Distance: <strong>{r.distanceKm} km</strong></div>
                          <div>Est. Time: <strong>{r.estimatedMinutes} min</strong></div>
                          <div>Traffic: <strong>{r.trafficCondition}</strong></div>
                          <div>Road: <strong>{r.roadCondition}</strong></div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Manual Journey Status Progression */}
                <div className="mt-4 pt-4 border-t border-slate-100">
                  <div className="text-[11px] font-semibold text-slate-500 mb-2">
                    Update Journey Status
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {JOURNEY_STEPS.map((st) => (
                      <button
                        key={st}
                        onClick={() => updateCaseStatus(activeCase.id, st)}
                        className={`text-[11px] font-semibold px-3 py-1.5 rounded-lg border transition cursor-pointer ${
                          activeCase.status === st
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {st === 'Completed' && <CheckCircle2 className="w-3 h-3 inline mr-1" />}
                        {st}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Right Sidebar: Live Chat */}
            <div className="space-y-4">
              <CaseChatPanel
                caseId={activeCase.id}
                role="driver"
                senderName={`${currentAmb.driverName} (${currentAmb.id})`}
                title="User Communication"
                quickMessages={[
                  'On my way with siren active.',
                  'Reached main junction, 2 mins away.',
                  'Arrived at your location.',
                ]}
              />
            </div>
          </div>
        )}

        {/* Weather & Road Conditions */}
        <div className="grid md:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-sm flex items-center gap-2 text-sky-700">
                <CloudSun className="w-4 h-4" /> Weather Report
              </h3>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                {SIMULATED_WEATHER.source} Data
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs mb-3">
              <div className="p-3 rounded-xl bg-sky-50">
                <div className="text-slate-500">Temp</div>
                <div className="text-lg font-bold text-sky-900">
                  {SIMULATED_WEATHER.temperatureC}°C
                </div>
              </div>
              <div className="p-3 rounded-xl bg-sky-50">
                <div className="text-slate-500 flex items-center gap-1"><Droplets className="w-3 h-3" /> Rain</div>
                <div className="text-lg font-bold text-sky-900">
                  {SIMULATED_WEATHER.rainProbability}%
                </div>
              </div>
              <div className="p-3 rounded-xl bg-sky-50">
                <div className="text-slate-500 flex items-center gap-1"><Wind className="w-3 h-3" /> Wind</div>
                <div className="text-lg font-bold text-sky-900">
                  {SIMULATED_WEATHER.windSpeedKmh} km/h
                </div>
              </div>
              <div className="p-3 rounded-xl bg-sky-50">
                <div className="text-slate-500 flex items-center gap-1"><Eye className="w-3 h-3" /> Vis.</div>
                <div className="text-lg font-bold text-sky-900">
                  {SIMULATED_WEATHER.visibilityKm} km
                </div>
              </div>
            </div>
            <p className="text-xs text-slate-600">{SIMULATED_WEATHER.alert}</p>
          </div>

          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-sm flex items-center gap-2 text-amber-700">
                <AlertTriangle className="w-4 h-4" /> Road Conditions
              </h3>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                Simulated Data
              </span>
            </div>
            <div className="space-y-2">
              {SIMULATED_ROAD_CONDITIONS.map((rc) => (
                <div
                  key={rc.id}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-start justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-semibold text-slate-900">{rc.segment}</div>
                    <div className="text-[11px] text-slate-600">{rc.suggestion}</div>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                      rc.severity === 'High'
                        ? 'bg-red-100 text-red-700'
                        : rc.severity === 'Medium'
                          ? 'bg-amber-100 text-amber-700'
                          : 'bg-blue-100 text-blue-700'
                    }`}
                  >
                    {rc.type}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
