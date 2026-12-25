import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CloudSun, MessageSquare, X, Droplets, Wind } from 'lucide-react';
import { useSATSS } from '../context/SATSSContext';
import type { CaseStatus, Hospital, RouteOption, TrafficLight } from '../types/satss';
import {
  calculateDistanceKm,
  generateTrafficLightsAlongRoute,
  SIMULATED_WEATHER,
} from '../data/mockData';
import { fetchOSRMRoutes } from '../lib/osrmRouting';
import { SATSSMap } from '../components/SATSSMap';
import { CaseChatPanel } from '../components/CaseChatPanel';

export const DriverPortal: React.FC = () => {
  const {
    state,
    acceptCase,
    selectRoute,
    startJourney,
    updateAmbulancePosition,
    updateCaseStatus,
    updateVehicleNotification,
    sendMessage,
  } = useSATSS();

  const [selectedAmbId, setSelectedAmbId] = useState('AMB-101');
  const [activeCaseId, setActiveCaseId] = useState<string | null>(null);
  const [selectedRoute, setSelectedRoute] = useState<RouteOption | null>(null);
  const [routeOptions, setRouteOptions] = useState<RouteOption[]>([]);
  const [trafficLights, setTrafficLights] = useState<TrafficLight[]>([]);
  const [activeSignalMsg, setActiveSignalMsg] = useState<string>('🚦 Standby');
  const [speedKmh, setSpeedKmh] = useState(0);
  const [isSimulating, setIsSimulating] = useState(false);

  const [isReturnLeg, setIsReturnLeg] = useState(false);
  const [selectedHospital, setSelectedHospital] = useState<Hospital | null>(null);
  const [vehicleTick, setVehicleTick] = useState(0);

  const [showWeatherModal, setShowWeatherModal] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const [showCallModal, setShowCallModal] = useState(false);
  const [callText, setCallText] = useState('Dialing…');
  const [seenUserCallId, setSeenUserCallId] = useState<string | null>(null);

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

  const speak = (text: string) => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 0.96;
      window.speechSynthesis.speak(u);
    }
  };

  useEffect(() => {
    return () => {
      if (animTimerRef.current) window.clearInterval(animTimerRef.current);
      notifTimersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  // Load 2-3 real OSRM road routes when active case changes (Scene Leg)
  useEffect(() => {
    if (!activeCase || isReturnLeg) return;
    let cancelled = false;
    fetchOSRMRoutes([currentAmb.lat, currentAmb.lng], [activeCase.lat, activeCase.lng]).then(
      (routes) => {
        if (!cancelled) {
          setRouteOptions(routes);
          if (routes[0] && !selectedRoute) {
            setSelectedRoute(routes[0]);
            const sigs = generateTrafficLightsAlongRoute(routes[0]);
            setTrafficLights(sigs);
            setActiveSignalMsg(`${sigs.length} signals ready`);
          }
        }
      }
    );
    return () => {
      cancelled = true;
    };
  }, [activeCase?.id, currentAmb.id, isReturnLeg]);

  const handleAccept = (caseId: string) => {
    acceptCase(caseId, currentAmb.id);
    setActiveCaseId(caseId);
    setSelectedRoute(null);
    setSelectedHospital(null);
    setIsReturnLeg(false);
  };

  const handleSelectRoute = (route: RouteOption) => {
    if (!activeCase || isSimulating) return;
    setSelectedRoute(route);
    const sigs = generateTrafficLightsAlongRoute(route);
    setTrafficLights(sigs);
    setActiveSignalMsg(`${sigs.length} signals on route`);
    selectRoute(activeCase.id, currentAmb.id, route);
  };

  const handlePickHospital = async (hosp: Hospital) => {
    if (!activeCase) return;
    setSelectedHospital(hosp);
    setIsReturnLeg(true);
    setSelectedRoute(null);
    setActiveSignalMsg(`Loading routes to ${hosp.name}…`);
    updateCaseStatus(activeCase.id, 'Patient onboard');
    const hospRoutes = await fetchOSRMRoutes(
      [currentAmb.lat, currentAmb.lng],
      [hosp.lat, hosp.lng]
    );
    setRouteOptions(hospRoutes);
    if (hospRoutes[0]) {
      setSelectedRoute(hospRoutes[0]);
      setTrafficLights(generateTrafficLightsAlongRoute(hospRoutes[0]));
      setActiveSignalMsg(`Route ready → ${hosp.name}`);
    }
  };

  const handleStartJourney = () => {
    if (!activeCase || !selectedRoute || isSimulating) return;
    startJourney(activeCase.id, currentAmb.id, selectedRoute);
    setIsSimulating(true);
    setSpeedKmh(38);
    speak(
      isReturnLeg
        ? `Ambulance departing to ${selectedHospital?.name ?? 'Government Hospital'}. Smart corridor engaged.`
        : 'Emergency ambulance departing. Smart signal corridor activated.'
    );

    const caseVehicles = state.vehicles.filter(
      (v) => v.caseId === activeCase.id && v.notificationStatus !== 'Not connected'
    );
    caseVehicles.forEach((v, idx) => {
      const t1 = window.setTimeout(() => updateVehicleNotification(v.id, 'Delivered'), 1400 + idx * 800);
      const t2 = window.setTimeout(() => updateVehicleNotification(v.id, 'Acknowledged'), 2800 + idx * 1000);
      notifTimersRef.current.push(t1, t2);
    });

    const coords = selectedRoute.coordinates;
    let stepIdx = 0;
    if (animTimerRef.current) window.clearInterval(animTimerRef.current);

    animTimerRef.current = window.setInterval(() => {
      stepIdx += 1;
      if (stepIdx >= coords.length) {
        if (animTimerRef.current) window.clearInterval(animTimerRef.current);
        setIsSimulating(false);
        setSpeedKmh(0);
        setTrafficLights((prev) => prev.map((s) => ({ ...s, state: 'red' })));
        if (isReturnLeg) {
          setActiveSignalMsg('✅ Patient Delivered');
          speak(`Arrived at ${selectedHospital?.name ?? 'hospital'}. Handover complete.`);
          updateCaseStatus(activeCase.id, 'Hospital reached');
        } else {
          setActiveSignalMsg('✅ Arrived at Scene');
          speak('Arrived at scene. Select a government hospital for transfer.');
          updateCaseStatus(activeCase.id, 'Reached emergency location');
        }
        return;
      }

      const [lat, lng] = coords[stepIdx];
      const progress = stepIdx / (coords.length - 1);
      const remainingKm = Math.max(
        0,
        Math.round(selectedRoute.distanceKm * (1 - progress) * 10) / 10
      );
      const etaMin = Math.max(1, Math.round(selectedRoute.estimatedMinutes * (1 - progress)));
      setSpeedKmh(Math.round(32 + Math.random() * 14));
      setVehicleTick((t) => t + 1);

      // Green within 250m, automatically back to RED once crossed
      setTrafficLights((prev) => {
        let nearestMsg = '';
        const updated = prev.map((sig) => {
          const dKm = calculateDistanceKm(lat, lng, sig.lat, sig.lng);
          if (dKm <= 0.25) {
            if (!nearestMsg) nearestMsg = `🟢 ${sig.name} — GREEN (${Math.round(dKm * 1000)}m)`;
            return { ...sig, state: 'green' as const };
          }
          return { ...sig, state: 'red' as const };
        });
        setActiveSignalMsg(nearestMsg || '🔴 Normal cycle — clearing corridor');
        return updated;
      });

      const nextStatus: CaseStatus | undefined = isReturnLeg
        ? 'Patient onboard'
        : progress > 0.65
          ? 'Approaching location'
          : undefined;

      updateAmbulancePosition(
        activeCase.id,
        currentAmb.id,
        lat,
        lng,
        remainingKm,
        etaMin,
        nextStatus
      );
    }, 1500);
  };

  const handleCompleteCase = () => {
    if (!activeCase) return;
    setIsReturnLeg(false);
    setSelectedHospital(null);
    setSelectedRoute(null);
    setTrafficLights([]);
    setActiveSignalMsg('🚦 Standby');
    setActiveCaseId(null);
    updateCaseStatus(activeCase.id, 'Completed');
  };

  const lastUserCall = activeCase
    ? [...state.messages]
        .reverse()
        .find((m) => m.caseId === activeCase.id && m.text === '__CALL_USER__')
    : undefined;
  const incomingUserCall =
    lastUserCall && lastUserCall.id !== seenUserCallId ? lastUserCall : null;

  const showHospitalPicker =
    activeCase &&
    !isSimulating &&
    !selectedHospital &&
    (activeCase.status === 'Reached emergency location' || activeCase.status === 'Patient onboard');

  return (
    <div className="h-screen flex flex-col bg-[#0b1120] text-[#f1f5f9] overflow-hidden">
      {/* Top Bar — 52px matching old ambulance.html */}
      <header className="h-[52px] shrink-0 bg-[#080f1e] border-b border-[#243556] flex items-center justify-between px-4 z-30">
        <div className="flex items-center gap-2.5 font-extrabold text-[15px]">
          <Link to="/" className="text-slate-400 hover:text-white transition" title="Home">
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <span>🚑</span>
          <span>Team Lifeline — Ambulance Driver</span>
        </div>

        <div className="hidden md:flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#10b981]/15 border border-[#10b981] text-[#6ee7b7]">
            <span className="w-2 h-2 rounded-full bg-[#10b981] animate-subtle-ping" />
            Synced
          </span>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#f59e0b]/15 border border-[#f59e0b] text-[#fcd34d]">
            {activeCase ? activeCase.status : 'Standby'}
          </span>
        </div>

        <div className="flex items-center gap-2 text-[11px]">
          <button
            onClick={() => setShowWeatherModal((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0ea5e9]/15 hover:bg-[#0ea5e9]/25 text-[#38bdf8] border border-[#0ea5e9]/40 font-bold cursor-pointer"
          >
            <CloudSun className="w-3.5 h-3.5" /> {SIMULATED_WEATHER.temperatureC}°C
          </button>
          <select
            value={selectedAmbId}
            onChange={(e) => setSelectedAmbId(e.target.value)}
            className="bg-[#182644] border border-[#243556] rounded-lg px-2 py-1 text-white font-semibold"
          >
            {state.ambulances.map((a) => (
              <option key={a.id} value={a.id}>
                {a.id} — {a.driverName.split(' ')[0]} ({a.status})
              </option>
            ))}
          </select>
          <Link to="/user" className="hidden sm:inline-block px-2 py-1 rounded border border-[#243556] hover:bg-[#182644] text-slate-200 font-semibold">
            User
          </Link>
          <Link to="/admin" className="hidden sm:inline-block px-2 py-1 rounded border border-[#243556] hover:bg-[#182644] text-slate-200 font-semibold">
            Admin
          </Link>
        </div>
      </header>

      {/* Main Split Grid — 360px Sidebar + Map (exact old ambulance.html) */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[360px_1fr] overflow-hidden relative">
        <aside className="bg-[#111d35] border-r border-[#243556] overflow-y-auto p-3.5 flex flex-col gap-3">
          {/* No Active Case: Show Incoming Requests */}
          {!activeCase ? (
            <div className="bg-[#182644] border border-[#ef4444]/40 rounded-[10px] p-3.5 space-y-2.5">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#f87171]">
                🚨 Incoming Emergency Requests ({availableRequests.length})
              </div>
              {availableRequests.length === 0 ? (
                <p className="text-xs text-[#94a3b8] py-4 text-center">
                  No new requests. Dial 108 in <b>/user</b> to dispatch.
                </p>
              ) : (
                availableRequests.map((c) => (
                  <div
                    key={c.id}
                    className="bg-[#0d1829] border border-[#ef4444]/40 rounded-lg p-3 space-y-1.5"
                  >
                    <div className="flex justify-between text-xs">
                      <b className="text-[#f87171]">{c.id}</b>
                      <span className="text-[#94a3b8]">{c.victims} victim(s)</span>
                    </div>
                    <div className="text-xs font-bold text-white">{c.userLocation}</div>
                    <div className="text-[11px] text-[#cbd5e1]">{c.description}</div>
                    <button
                      onClick={() => handleAccept(c.id)}
                      className="w-full py-2 mt-1 rounded-lg bg-[#ef4444] hover:bg-red-600 text-white text-xs font-bold cursor-pointer"
                    >
                      ACCEPT CASE
                    </button>
                  </div>
                ))
              )}
            </div>
          ) : (
            <>
              {/* 1. Incident Card */}
              <div className="bg-[#182644] border border-[#ef4444]/40 rounded-[10px] p-3">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-extrabold uppercase text-[#f87171]">
                    🚨 Emergency Incident
                  </span>
                  <span className="text-[10px] font-mono text-[#94a3b8]">{activeCase.id}</span>
                </div>
                <div className="text-xs text-white font-semibold mb-0.5">
                  {activeCase.userLocation}
                </div>
                <div className="text-[11px] text-[#94a3b8] mb-2.5">
                  {activeCase.victims} victim(s) · {activeCase.description}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => {
                      setShowCallModal(true);
                      setCallText('Ringing emergency caller in real time…');
                      sendMessage(
                        activeCase.id,
                        'driver',
                        `${currentAmb.driverName} (${currentAmb.id})`,
                        '__CALL_DRIVER__'
                      );
                      setTimeout(() => {
                        setCallText(
                          'Call alert sent to caller device! Use User Chat microphone to exchange voice notes.'
                        );
                      }, 1200);
                    }}
                    className="py-2 rounded-lg bg-[#ef4444] hover:bg-red-600 text-white text-[11px] font-bold cursor-pointer"
                  >
                    📞 Call Victim
                  </button>
                  <button
                    onClick={() => setShowChat((v) => !v)}
                    className="py-2 rounded-lg bg-[#0ea5e9] hover:bg-sky-600 text-white text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" /> User Chat
                  </button>
                </div>
              </div>

              {/* 2. Live Journey Stats Card */}
              {(isSimulating || activeCase.etaMinutes) && (
                <div className="bg-[#182644] border border-[#243556] rounded-[10px] p-3">
                  <div className="text-[11px] font-extrabold uppercase text-[#0ea5e9] mb-2">
                    📊 Live Journey
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div>
                      <div className="text-[10px] text-[#94a3b8]">Speed</div>
                      <div className="text-xl font-black font-mono text-white">{speedKmh}</div>
                      <div className="text-[9px] text-[#94a3b8]">km/h</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#94a3b8]">Dist Left</div>
                      <div className="text-lg font-black font-mono text-white">
                        {activeCase.remainingDistanceKm ?? '—'} km
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#94a3b8]">ETA</div>
                      <div className="text-lg font-black font-mono text-[#10b981]">
                        {activeCase.etaMinutes ?? '—'} min
                      </div>
                    </div>
                  </div>
                  <div className="mt-2 bg-black/30 px-2 py-1.5 rounded text-center text-[11px] font-bold text-[#6ee7b7]">
                    {activeSignalMsg}
                  </div>
                </div>
              )}

              {/* 3. Mission Complete Card */}
              {activeCase.status === 'Hospital reached' ? (
                <div className="bg-[#182644] border border-[#10b981] rounded-[10px] p-5 text-center">
                  <div className="text-4xl mb-2">🏥</div>
                  <div className="text-base font-black text-[#34d399] mb-1">Patient Delivered!</div>
                  <p className="text-xs text-[#94a3b8] mb-4">
                    Handed over at <b className="text-white">{selectedHospital?.name ?? 'Government Hospital'}</b>.
                  </p>
                  <button
                    onClick={handleCompleteCase}
                    className="w-full py-2.5 rounded-lg bg-[#10b981] hover:bg-emerald-600 text-white text-xs font-extrabold cursor-pointer"
                  >
                    ✅ Complete &amp; Return to Base
                  </button>
                </div>
              ) : showHospitalPicker ? (
                /* 4. Hospital Selection Card (exact old ambulance.html) */
                <div className="bg-[#182644] border border-[#8b5cf6] rounded-[10px] p-3 space-y-2.5">
                  <div className="text-[11px] font-extrabold uppercase text-[#c084fc]">
                    🏥 Select Government Hospital
                  </div>
                  <div className="bg-[#10b981]/10 border border-[#10b981] px-2.5 py-1.5 rounded text-[11px] text-[#6ee7b7]">
                    ✅ Arrived at scene. Pick hospital for transfer:
                  </div>
                  {state.hospitals.map((h, i) => (
                    <div
                      key={h.id}
                      className={`p-2.5 rounded-lg bg-[#0d1829] border ${
                        i === 0 ? 'border-[#10b981]' : 'border-[#243556]'
                      }`}
                    >
                      <div className="flex justify-between items-center mb-1">
                        <b className="text-xs text-white">{h.name}</b>
                        {i === 0 && (
                          <span className="bg-[#10b981] text-[#022c22] text-[9px] font-black px-1.5 py-0.5 rounded">
                            REC
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-[#94a3b8] mb-2">
                        Beds: <b className="text-[#38bdf8]">{h.bedsAvailable}</b> · {h.type}
                      </div>
                      <button
                        onClick={() => handlePickHospital(h)}
                        className="w-full py-1.5 rounded bg-[#10b981] hover:bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                      >
                        🏥 Select &amp; View Routes
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                /* 5. Route Selection Cards (exact old .route-card 4-col metrics) */
                <div className="bg-[#182644] border border-[#243556] rounded-[10px] p-3">
                  <div
                    className={`text-[11px] font-extrabold uppercase mb-1 ${
                      isReturnLeg ? 'text-[#c084fc]' : 'text-[#10b981]'
                    }`}
                  >
                    {isReturnLeg ? '🛣️ Route to Hospital' : '🛣️ Route to Scene'}
                  </div>
                  <p className="text-[11px] text-[#94a3b8] mb-2.5">
                    Select route then press <b>Go</b>:
                  </p>

                  <div className="space-y-2">
                    {routeOptions.map((r, idx) => {
                      const active = selectedRoute?.id === r.id;
                      return (
                        <button
                          key={r.id}
                          onClick={() => handleSelectRoute(r)}
                          className={`w-full text-left p-2.5 rounded-lg bg-[#0d1829] border-2 transition cursor-pointer ${
                            active ? 'border-[#10b981] bg-[#10b981]/10' : 'border-[#243556]'
                          }`}
                        >
                          <div className="flex justify-between items-center mb-1.5">
                            <b className="text-xs" style={{ color: r.color }}>
                              {r.name}
                            </b>
                            {idx === 0 && (
                              <span className="bg-[#10b981] text-[#022c22] text-[9px] font-black px-1.5 py-0.5 rounded">
                                BEST
                              </span>
                            )}
                          </div>
                          <div className="grid grid-cols-4 gap-1 bg-black/30 p-1.5 rounded text-center">
                            <div>
                              <div className="text-[8px] text-[#94a3b8] uppercase">Time</div>
                              <div className="text-xs font-black" style={{ color: r.color }}>
                                {r.estimatedMinutes}m
                              </div>
                            </div>
                            <div>
                              <div className="text-[8px] text-[#94a3b8] uppercase">Dist</div>
                              <div className="text-xs font-black text-white">{r.distanceKm}km</div>
                            </div>
                            <div>
                              <div className="text-[8px] text-[#94a3b8] uppercase">Signals</div>
                              <div className="text-xs font-black text-[#38bdf8]">3</div>
                            </div>
                            <div>
                              <div className="text-[8px] text-[#94a3b8] uppercase">Vehicles</div>
                              <div className="text-xs font-black text-white">{18 + idx * 14}</div>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    onClick={handleStartJourney}
                    disabled={!selectedRoute || isSimulating}
                    className={`w-full mt-3 py-2.5 rounded-lg text-white text-xs font-extrabold cursor-pointer ${
                      !selectedRoute || isSimulating
                        ? 'bg-slate-700 text-slate-400 cursor-not-allowed'
                        : isReturnLeg
                          ? 'bg-[#8b5cf6] hover:bg-purple-600'
                          : 'bg-[#10b981] hover:bg-emerald-600'
                    }`}
                  >
                    {isSimulating
                      ? '⏳ Journey in Progress…'
                      : isReturnLeg
                        ? '🏥 Go — Transfer Patient'
                        : '🚀 Go — Start Journey'}
                  </button>
                </div>
              )}
            </>
          )}
        </aside>

        {/* Right Full-Height Map */}
        <div className="relative h-full w-full">
          {/* Floating Dark HUD Pill */}
          <div className="absolute top-3 left-3 right-3 z-[600] pointer-events-none">
            <div className="bg-[#0f172a]/92 backdrop-blur-md border border-white/15 rounded-[10px] px-4 py-2 flex flex-wrap items-center gap-5 shadow-2xl">
              <div>
                <div className="text-[9px] uppercase font-bold text-[#94a3b8]">Speed</div>
                <div className="text-lg font-black font-mono text-white">{speedKmh}</div>
              </div>
              <div>
                <div className="text-[9px] uppercase font-bold text-[#94a3b8]">Dist Left</div>
                <div className="text-lg font-black font-mono text-white">
                  {activeCase?.remainingDistanceKm ?? '—'} km
                </div>
              </div>
              <div>
                <div className="text-[9px] uppercase font-bold text-[#94a3b8]">ETA</div>
                <div className="text-lg font-black font-mono text-[#10b981]">
                  {activeCase?.etaMinutes ? `${activeCase.etaMinutes} min` : '—'}
                </div>
              </div>
              <div className="text-xs font-bold text-[#6ee7b7]">{activeSignalMsg}</div>
            </div>
          </div>

          <SATSSMap
            center={[currentAmb.lat, currentAmb.lng]}
            zoom={14}
            height="100%"
            hospitals={state.hospitals}
            ambulances={[currentAmb]}
            cases={activeCase ? [activeCase] : []}
            routes={routeOptions}
            selectedRouteId={selectedRoute?.id ?? activeCase?.selectedRouteId ?? null}
            trafficLights={trafficLights}
            vehicles={
              activeCase
                ? state.vehicles
                    .filter((v) => v.caseId === activeCase.id)
                    .map((v, i) => ({
                      ...v,
                      lat: v.lat + Math.sin((vehicleTick + i) * 0.45) * 0.00018,
                      lng: v.lng + Math.cos((vehicleTick + i) * 0.45) * 0.00018,
                    }))
                : []
            }
            fitBoundsPoints={
              selectedRoute && selectedRoute.coordinates.length >= 2
                ? selectedRoute.coordinates
                : undefined
            }
          />

          {/* Floating User Chat Drawer */}
          {showChat && activeCase && (
            <div className="absolute bottom-4 right-4 z-[700] w-80 max-w-[90vw] shadow-2xl">
              <div className="relative">
                <button
                  onClick={() => setShowChat(false)}
                  className="absolute -top-2 -right-2 z-10 w-6 h-6 rounded-full bg-slate-800 text-white border border-slate-600 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
                <CaseChatPanel
                  caseId={activeCase.id}
                  role="driver"
                  senderName={`${currentAmb.driverName} (${currentAmb.id})`}
                  title="User Chat"
                  dark
                  quickMessages={['On my way!', '2 mins away.', 'Reached location.']}
                />
              </div>
            </div>
          )}

          {/* Weather Report Popover */}
          {showWeatherModal && (
            <div className="absolute top-16 right-3 z-[800] w-72 bg-[#111d35] border border-[#243556] rounded-2xl p-4 shadow-2xl text-xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="font-extrabold text-[#38bdf8] flex items-center gap-1.5">
                  <CloudSun className="w-4 h-4" /> Kamareddy Weather
                </div>
                <button onClick={() => setShowWeatherModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="bg-[#0d1829] p-2.5 rounded-lg">
                  <div className="text-[#94a3b8] text-[10px]">Temp</div>
                  <div className="text-xl font-black text-white">{SIMULATED_WEATHER.temperatureC}°C</div>
                </div>
                <div className="bg-[#0d1829] p-2.5 rounded-lg">
                  <div className="text-[#94a3b8] text-[10px] flex items-center gap-1"><Droplets className="w-3 h-3" /> Rain</div>
                  <div className="text-xl font-black text-[#38bdf8]">{SIMULATED_WEATHER.rainProbability}%</div>
                </div>
                <div className="bg-[#0d1829] p-2.5 rounded-lg">
                  <div className="text-[#94a3b8] text-[10px] flex items-center gap-1"><Wind className="w-3 h-3" /> Wind</div>
                  <div className="font-bold text-white">{SIMULATED_WEATHER.windSpeedKmh} km/h</div>
                </div>
                <div className="bg-[#0d1829] p-2.5 rounded-lg">
                  <div className="text-[#94a3b8] text-[10px]">Visibility</div>
                  <div className="font-bold text-white">{SIMULATED_WEATHER.visibilityKm} km</div>
                </div>
              </div>
              <p className="text-[11px] text-[#cbd5e1]">{SIMULATED_WEATHER.alert}</p>
            </div>
          )}
        </div>
      </div>

      {/* Real-time Incoming Call Banner from User */}
      {incomingUserCall && (
        <div className="fixed inset-0 z-[8500] bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#111827] border-2 border-[#10b981] rounded-2xl p-6 max-w-sm w-full text-center shadow-2xl">
            <div className="text-5xl mb-2 animate-bounce">📞</div>
            <h3 className="text-lg font-black text-white mb-1">Incoming Call from Caller!</h3>
            <p className="text-xs text-[#6ee7b7] mb-5">{incomingUserCall.senderName}</p>
            <div className="flex justify-center gap-4">
              <button
                onClick={() => {
                  setSeenUserCallId(incomingUserCall.id);
                  setShowChat(true);
                }}
                className="px-5 py-2.5 rounded-full bg-[#10b981] hover:bg-emerald-600 text-white text-xs font-bold cursor-pointer"
              >
                Open Chat &amp; Voice
              </button>
              <button
                onClick={() => setSeenUserCallId(incomingUserCall.id)}
                className="px-5 py-2.5 rounded-full bg-[#ef4444] hover:bg-red-600 text-white text-xs font-bold cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Simulated Call Modal */}
      {showCallModal && (
        <div className="fixed inset-0 z-[8000] bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#111827] border border-[#374151] rounded-2xl p-6 max-w-sm w-full text-center shadow-2xl">
            <div className="text-5xl mb-3">📲</div>
            <h3 className="text-base font-bold text-white mb-1">Calling Victim / Caller…</h3>
            <div className="bg-black/35 border border-[#243556] rounded-lg p-3 text-xs text-[#38bdf8] my-4 min-h-[48px]">
              {callText}
            </div>
            <button
              onClick={() => setShowCallModal(false)}
              className="w-12 h-12 rounded-full bg-[#ef4444] text-white font-bold mx-auto flex items-center justify-center cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
