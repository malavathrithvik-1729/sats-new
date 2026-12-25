import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  CloudSun,
  Eye,
  Trash2,
  X,
  ClipboardList,
  Droplets,
  Wind,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import { useSATSS } from '../context/SATSSContext';
import type { Ambulance, EmergencyCase, SimulatedVehicle } from '../types/satss';
import { SIMULATED_WEATHER } from '../data/mockData';
import { SATSSMap } from '../components/SATSSMap';

export const AdminPortal: React.FC = () => {
  const { state, clearAllCases, getRoutesForCase } = useSATSS();

  const [showCasesDrawer, setShowCasesDrawer] = useState(false);
  const [showWeatherModal, setShowWeatherModal] = useState(false);
  const [selectedCase, setSelectedCase] = useState<EmergencyCase | null>(null);
  const [selectedAmbulance, setSelectedAmbulance] = useState<Ambulance | null>(null);
  const [selectedVehicle, setSelectedVehicle] = useState<SimulatedVehicle | null>(null);

  const availableCount = state.ambulances.filter((a) => a.status === 'available').length;
  const activeCases = state.cases.filter((c) => c.status !== 'Completed');

  const notifChartData = [
    {
      name: 'Pending',
      count: state.vehicles.filter((v) => v.notificationStatus === 'Pending').length,
      color: '#94a3b8',
    },
    {
      name: 'Sent',
      count: state.vehicles.filter((v) => v.notificationStatus === 'Sent').length,
      color: '#f59e0b',
    },
    {
      name: 'Delivered',
      count: state.vehicles.filter((v) => v.notificationStatus === 'Delivered').length,
      color: '#38bdf8',
    },
    {
      name: 'Ack',
      count: state.vehicles.filter((v) => v.notificationStatus === 'Acknowledged').length,
      color: '#10b981',
    },
    {
      name: 'Offline',
      count: state.vehicles.filter((v) => v.notificationStatus === 'Not connected').length,
      color: '#ef4444',
    },
  ];

  // Show routes for any active assigned case that has a selected route
  const activeRoutes = useMemo(() => {
    const out = [];
    for (const c of activeCases) {
      if (c.assignedAmbulanceId && c.selectedRouteId) {
        const opts = getRoutesForCase(c.id, c.assignedAmbulanceId);
        const match = opts.find((r) => r.id === c.selectedRouteId) ?? opts[0];
        if (match) out.push(match);
      }
    }
    return out;
  }, [activeCases, getRoutesForCase]);

  const focusedCase = selectedCase ?? activeCases[0] ?? null;

  return (
    <div className="h-screen flex flex-col bg-[#0b1120] text-[#f1f5f9] overflow-hidden">
      {/* Top Bar — 52px Team Lifeline dark header */}
      <header className="h-[52px] shrink-0 bg-[#080f1e] border-b border-[#243556] flex items-center justify-between px-4 z-30">
        <div className="flex items-center gap-2.5 font-extrabold text-[15px]">
          <Link to="/" className="text-slate-400 hover:text-white transition" title="Home">
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <span>🛡️</span>
          <span>Team Lifeline — Admin Monitor</span>
        </div>

        <div className="hidden md:flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#10b981]/15 border border-[#10b981] text-[#6ee7b7]">
            {availableCount}/{state.ambulances.length} Ambulances Available
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#0ea5e9]/15 border border-[#0ea5e9]/40 text-[#38bdf8]">
            <Eye className="w-3.5 h-3.5" /> Monitoring Only
          </span>
        </div>

        <div className="flex items-center gap-2 text-[11px]">
          <button
            onClick={() => setShowWeatherModal((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0ea5e9]/15 hover:bg-[#0ea5e9]/25 text-[#38bdf8] border border-[#0ea5e9]/40 font-bold cursor-pointer"
          >
            <CloudSun className="w-3.5 h-3.5" /> {SIMULATED_WEATHER.temperatureC}°C
          </button>
          <button
            onClick={() => setShowCasesDrawer((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#182644] hover:bg-[#243556] text-white border border-[#243556] font-bold cursor-pointer"
          >
            <ClipboardList className="w-3.5 h-3.5 text-[#f59e0b]" /> Cases ({state.cases.length})
          </button>
          <button
            onClick={async () => {
              if (
                window.confirm(
                  'Delete ALL emergency cases, vehicle alerts, and messages from Supabase and reset ambulances to base?'
                )
              ) {
                await clearAllCases();
                setSelectedCase(null);
                setSelectedVehicle(null);
                setSelectedAmbulance(null);
              }
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#ef4444]/15 hover:bg-[#ef4444]/30 text-[#fca5a5] border border-[#ef4444]/40 font-bold cursor-pointer"
            title="Delete all cases from Supabase"
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear
          </button>
          <Link
            to="/user"
            className="hidden sm:inline-block px-2 py-1 rounded border border-[#243556] hover:bg-[#182644] text-slate-200 font-semibold"
          >
            User
          </Link>
          <Link
            to="/driver"
            className="hidden sm:inline-block px-2 py-1 rounded border border-[#243556] hover:bg-[#182644] text-slate-200 font-semibold"
          >
            Driver
          </Link>
        </div>
      </header>

      {/* FULL-SCREEN LIVE MAP */}
      <div className="relative flex-1 overflow-hidden">
        <SATSSMap
          height="100%"
          hospitals={state.hospitals}
          ambulances={state.ambulances}
          cases={state.cases}
          vehicles={state.vehicles}
          routes={activeRoutes}
          onSelectAmbulance={(a) => {
            setSelectedAmbulance(a);
            setSelectedVehicle(null);
            setShowCasesDrawer(true);
          }}
          onSelectVehicle={(v) => {
            setSelectedVehicle(v);
            setSelectedAmbulance(null);
            setShowCasesDrawer(true);
          }}
          onSelectCase={(c) => {
            setSelectedCase(c);
            setSelectedAmbulance(null);
            setSelectedVehicle(null);
            setShowCasesDrawer(true);
          }}
        />

        {/* Floating Bottom-Left Ambulance Fleet Strip (3 ambulances with icons & status) */}
        <div className="absolute bottom-4 left-4 z-[600] flex flex-wrap gap-2">
          {state.ambulances.map((a) => {
            const isAvail = a.status === 'available';
            return (
              <button
                key={a.id}
                onClick={() => {
                  setSelectedAmbulance(a);
                  setSelectedVehicle(null);
                  setShowCasesDrawer(true);
                }}
                className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#0f172a]/92 backdrop-blur-md border border-[#243556] hover:border-[#38bdf8] shadow-xl text-left cursor-pointer"
              >
                <span className="text-lg">🚑</span>
                <div className="leading-tight">
                  <div className="text-xs font-extrabold text-white">{a.id}</div>
                  <div
                    className={`text-[10px] font-bold uppercase ${
                      isAvail ? 'text-[#10b981]' : 'text-[#f59e0b]'
                    }`}
                  >
                    {a.status} · {a.driverName.split(' ')[0]}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Right-Side Cases & Telemetry Drawer (Monitoring-Only) */}
        {showCasesDrawer && (
          <aside className="absolute top-0 right-0 bottom-0 w-96 max-w-[92vw] z-[700] bg-[#111d35] border-l border-[#243556] shadow-2xl flex flex-col overflow-hidden">
            <div className="px-4 py-3 bg-[#080f1e] border-b border-[#243556] flex items-center justify-between">
              <div className="font-extrabold text-sm text-white">Cases &amp; Route Monitor</div>
              <button
                onClick={() => setShowCasesDrawer(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
              {/* Selected Vehicle or Ambulance Inspector */}
              {selectedVehicle && (
                <div className="bg-[#182644] border border-[#f59e0b]/50 rounded-[10px] p-3 text-xs space-y-1.5">
                  <div className="font-extrabold text-[#fcd34d]">🚗 {selectedVehicle.id}</div>
                  <div>Status: <b className="text-white">{selectedVehicle.notificationStatus}</b></div>
                  <div>Case: <b>{selectedVehicle.caseId ?? '—'}</b> · Amb: <b>{selectedVehicle.ambulanceId ?? '—'}</b></div>
                  <div className="font-mono text-[10px] text-[#94a3b8]">
                    {selectedVehicle.lat.toFixed(5)}, {selectedVehicle.lng.toFixed(5)}
                  </div>
                </div>
              )}

              {selectedAmbulance && (
                <div className="bg-[#182644] border border-[#10b981]/50 rounded-[10px] p-3 text-xs space-y-1.5">
                  <div className="font-extrabold text-[#34d399]">🚑 {selectedAmbulance.id}</div>
                  <div>Driver: <b className="text-white">{selectedAmbulance.driverName}</b></div>
                  <div>Status: <b className="uppercase">{selectedAmbulance.status}</b></div>
                  <div>Assigned Case: <b>{selectedAmbulance.assignedCaseId ?? 'None'}</b></div>
                  <div>Route: <b>{selectedAmbulance.currentRouteId ?? '—'}</b></div>
                </div>
              )}

              {/* Active Cases List */}
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#94a3b8] mb-2">
                  Emergency Cases ({state.cases.length})
                </div>
                {state.cases.length === 0 ? (
                  <div className="text-xs text-slate-400 bg-[#0d1829] p-4 rounded-lg border border-dashed border-[#243556] text-center">
                    No emergency cases recorded.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {state.cases.map((c) => {
                      const isSel = focusedCase?.id === c.id;
                      return (
                        <div
                          key={c.id}
                          onClick={() => {
                            setSelectedCase(c);
                            setSelectedVehicle(null);
                            setSelectedAmbulance(null);
                          }}
                          className={`p-3 rounded-[10px] border cursor-pointer text-xs space-y-1 ${
                            isSel
                              ? 'bg-[#182644] border-[#38bdf8]'
                              : 'bg-[#0d1829] border-[#243556] hover:border-slate-500'
                          }`}
                        >
                          <div className="flex justify-between items-center">
                            <b className="text-[#f87171]">{c.id}</b>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0ea5e9]/20 text-[#38bdf8]">
                              {c.status}
                            </span>
                          </div>
                          <div className="font-semibold text-white">{c.userLocation}</div>
                          <div className="text-[11px] text-[#94a3b8]">{c.description}</div>
                          <div className="flex justify-between text-[11px] pt-1 border-t border-[#243556]/60 text-[#cbd5e1]">
                            <span>Amb: <b>{c.assignedAmbulanceId ?? 'Pending'}</b></span>
                            <span>Route: <b>{c.selectedRouteId ?? '—'}</b></span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Vehicles on Focused Case Route */}
              {focusedCase && (
                <div className="bg-[#0d1829] border border-[#243556] rounded-[10px] p-3">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#38bdf8] mb-2">
                    Vehicles on {focusedCase.id} Route
                  </div>
                  <div className="h-32">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={notifChartData}>
                        <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 10 }} />
                        <YAxis allowDecimals={false} tick={{ fill: '#94a3b8', fontSize: 10 }} width={20} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#0f172a',
                            borderColor: '#243556',
                            fontSize: 11,
                          }}
                        />
                        <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                          {notifChartData.map((entry) => (
                            <Cell key={entry.name} fill={entry.color} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}

        {/* Top-Right Weather Report Modal */}
        {showWeatherModal && (
          <div className="absolute top-3 right-3 z-[800] w-72 bg-[#111d35] border border-[#243556] rounded-2xl p-4 shadow-2xl text-xs space-y-3">
            <div className="flex items-center justify-between">
              <div className="font-extrabold text-[#38bdf8] flex items-center gap-1.5">
                <CloudSun className="w-4 h-4" /> Kamareddy Weather
              </div>
              <button
                onClick={() => setShowWeatherModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="bg-[#0d1829] p-2.5 rounded-lg">
                <div className="text-[#94a3b8] text-[10px]">Temperature</div>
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
            <div className="text-[10px] text-amber-300 font-semibold">Simulated Fallback Data</div>
          </div>
        )}
      </div>
    </div>
  );
};
