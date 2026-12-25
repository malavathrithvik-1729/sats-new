import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Ambulance as AmbulanceIcon,
  ArrowLeft,
  Building2,
  Database,
  Eye,
  Radio,
  ShieldCheck,
  Wifi,
  CloudSun,
  Map as MapIcon,
  Car,
  Trash2,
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
import { calculateDistanceKm, getNearestGovernmentHospital } from '../data/mockData';
import { SATSSMap } from '../components/SATSSMap';

export const AdminPortal: React.FC = () => {
  const { state, clearAllCases } = useSATSS();

  const [selectedCase, setSelectedCase] = useState<EmergencyCase | null>(null);
  const [selectedAmbulance, setSelectedAmbulance] = useState<Ambulance | null>(null);
  const [selectedVehicle, setSelectedVehicle] = useState<SimulatedVehicle | null>(null);

  const activeCases = state.cases.filter((c) => c.status !== 'Completed');
  const completedCases = state.cases.filter((c) => c.status === 'Completed');
  const availableAmbulances = state.ambulances.filter((a) => a.status === 'available');
  const busyAmbulances = state.ambulances.filter((a) => a.status === 'busy');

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
      color: '#3b82f6',
    },
    {
      name: 'Acknowledged',
      count: state.vehicles.filter((v) => v.notificationStatus === 'Acknowledged').length,
      color: '#22c55e',
    },
    {
      name: 'Not connected',
      count: state.vehicles.filter((v) => v.notificationStatus === 'Not connected').length,
      color: '#ef4444',
    },
  ];

  const kpis = [
    { label: 'Total Cases', value: state.cases.length, icon: Activity, accent: 'text-blue-400' },
    { label: 'Active Cases', value: activeCases.length, icon: Radio, accent: 'text-red-400' },
    { label: 'Completed Cases', value: completedCases.length, icon: ShieldCheck, accent: 'text-emerald-400' },
    { label: 'Available Ambulances', value: availableAmbulances.length, icon: AmbulanceIcon, accent: 'text-sky-400' },
    { label: 'Busy Ambulances', value: busyAmbulances.length, icon: AmbulanceIcon, accent: 'text-orange-400' },
    { label: 'Total Ambulances', value: state.ambulances.length, icon: AmbulanceIcon, accent: 'text-slate-300' },
    { label: 'Govt. Hospitals', value: state.hospitals.length, icon: Building2, accent: 'text-emerald-400' },
    { label: 'Connected Vehicles', value: state.vehicles.length, icon: Car, accent: 'text-amber-400' },
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-14">
      {/* Header */}
      <header className="bg-slate-900/90 backdrop-blur border-b border-slate-800 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="p-2 rounded-xl hover:bg-slate-800 text-slate-400 transition"
              title="Back to Launcher"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1 className="font-bold text-base text-white flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-500 animate-subtle-ping" />
                SATSS Admin Monitoring Center
              </h1>
              <p className="text-[11px] text-slate-400">
                Read-Only Supervisory Portal · No Dispatch or Manual Notification Controls
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={async () => {
                if (
                  window.confirm(
                    'Delete ALL emergency cases, vehicle alerts, and messages from Supabase and reset ambulances to available?'
                  )
                ) {
                  await clearAllCases();
                  setSelectedCase(null);
                  setSelectedVehicle(null);
                  setSelectedAmbulance(null);
                }
              }}
              className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1.5 rounded-lg bg-red-600/20 hover:bg-red-600/35 text-red-300 border border-red-500/30 cursor-pointer"
              title="Delete all cases from Supabase"
            >
              <Trash2 className="w-3.5 h-3.5" /> Clear Cases
            </button>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-full bg-blue-500/15 text-blue-300 border border-blue-500/30">
              <Eye className="w-3.5 h-3.5" /> Monitoring Only
            </span>
            <Link
              to="/user"
              className="text-xs font-medium px-2.5 py-1.5 rounded-lg bg-red-600/90 hover:bg-red-600 text-white"
            >
              User
            </Link>
            <Link
              to="/driver"
              className="text-xs font-medium px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
            >
              Driver
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-5 py-6 space-y-6">
        {/* KPI Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
          {kpis.map((k) => {
            const Icon = k.icon;
            return (
              <div
                key={k.label}
                className="rounded-2xl bg-slate-900 border border-slate-800 p-4 flex items-center justify-between"
              >
                <div>
                  <div className="text-2xl font-bold text-white">{k.value}</div>
                  <div className="text-xs text-slate-400 mt-0.5">{k.label}</div>
                </div>
                <Icon className={`w-6 h-6 ${k.accent} opacity-80`} />
              </div>
            );
          })}
        </div>

        {/* Central Map + Inspector Side Panel */}
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 rounded-2xl bg-slate-900 border border-slate-800 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 className="font-bold text-sm text-white flex items-center gap-2">
                <MapIcon className="w-4 h-4 text-blue-400" />
                Central Live Geographic Map
              </h2>
              <div className="flex flex-wrap gap-3 text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1"><i className="w-2.5 h-2.5 rounded-full bg-red-500" /> Emergency</span>
                <span className="inline-flex items-center gap-1"><i className="w-2.5 h-2.5 rounded-full bg-blue-500" /> Available Amb.</span>
                <span className="inline-flex items-center gap-1"><i className="w-2.5 h-2.5 rounded-full bg-orange-500" /> Busy Amb.</span>
                <span className="inline-flex items-center gap-1"><i className="w-2.5 h-2.5 rounded bg-emerald-500" /> Govt. Hospital</span>
                <span className="inline-flex items-center gap-1"><i className="w-2 h-2 rounded-full bg-amber-400" /> Vehicle Dot</span>
              </div>
            </div>
            <SATSSMap
              height="420px"
              hospitals={state.hospitals}
              ambulances={state.ambulances}
              cases={state.cases}
              vehicles={state.vehicles}
              onSelectAmbulance={(a) => {
                setSelectedAmbulance(a);
                setSelectedVehicle(null);
                setSelectedCase(null);
              }}
              onSelectVehicle={(v) => {
                setSelectedVehicle(v);
                setSelectedAmbulance(null);
                setSelectedCase(null);
              }}
              onSelectCase={(c) => {
                setSelectedCase(c);
                setSelectedAmbulance(null);
                setSelectedVehicle(null);
              }}
            />
          </div>

          {/* Inspector Panel (Read-only) */}
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 flex flex-col gap-4">
            <h2 className="font-bold text-sm text-white border-b border-slate-800 pb-2">
              Live Telemetry Inspector
            </h2>

            {selectedVehicle ? (
              <div className="space-y-2.5 text-xs">
                <div className="text-amber-400 font-bold text-sm">{selectedVehicle.id}</div>
                <p className="text-slate-400">Simulated Connected Vehicle</p>
                <div className="bg-slate-800/70 rounded-xl p-3 space-y-2">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Status</span>
                    <span className="font-bold text-white">{selectedVehicle.notificationStatus}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Location</span>
                    <span className="font-mono">
                      {selectedVehicle.lat.toFixed(4)}, {selectedVehicle.lng.toFixed(4)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Ambulance ID</span>
                    <span>{selectedVehicle.ambulanceId ?? '—'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Case ID</span>
                    <span>{selectedVehicle.caseId ?? '—'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Notified At</span>
                    <span>
                      {selectedVehicle.notificationTime
                        ? new Date(selectedVehicle.notificationTime).toLocaleTimeString()
                        : '—'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Acknowledged At</span>
                    <span>
                      {selectedVehicle.ackTime
                        ? new Date(selectedVehicle.ackTime).toLocaleTimeString()
                        : '—'}
                    </span>
                  </div>
                </div>
              </div>
            ) : selectedAmbulance ? (
              <div className="space-y-2.5 text-xs">
                <div className="text-blue-400 font-bold text-sm">{selectedAmbulance.id}</div>
                <p className="text-slate-400">{selectedAmbulance.driverName} · {selectedAmbulance.vehicleNumber}</p>
                <div className="bg-slate-800/70 rounded-xl p-3 space-y-2">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Availability</span>
                    <span className="uppercase font-bold text-white">{selectedAmbulance.status}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">GPS</span>
                    <span className="font-mono">
                      {selectedAmbulance.lat.toFixed(4)}, {selectedAmbulance.lng.toFixed(4)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Assigned Case</span>
                    <span>{selectedAmbulance.assignedCaseId ?? 'None'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Selected Route</span>
                    <span>{selectedAmbulance.currentRouteId ?? '—'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">ETA</span>
                    <span>{selectedAmbulance.etaMinutes ? `${selectedAmbulance.etaMinutes} min` : '—'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Nearest Govt. Hosp.</span>
                    <span className="text-right">
                      {(() => {
                        const h = getNearestGovernmentHospital(
                          selectedAmbulance.lat,
                          selectedAmbulance.lng
                        );
                        return `${h.name.split(' ')[0]} (${calculateDistanceKm(
                          selectedAmbulance.lat,
                          selectedAmbulance.lng,
                          h.lat,
                          h.lng
                        )} km)`;
                      })()}
                    </span>
                  </div>
                </div>
              </div>
            ) : selectedCase ? (
              <div className="space-y-2.5 text-xs">
                <div className="text-red-400 font-bold text-sm">{selectedCase.id}</div>
                <p className="text-slate-300">{selectedCase.userLocation}</p>
                <div className="bg-slate-800/70 rounded-xl p-3 space-y-2">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Status</span>
                    <span className="font-bold text-white">{selectedCase.status}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Victims</span>
                    <span>{selectedCase.victims}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Assigned Ambulance</span>
                    <span>{selectedCase.assignedAmbulanceId ?? 'Pending'}</span>
                  </div>
                  <div className="pt-1 border-t border-slate-700 text-slate-300">
                    {selectedCase.description}
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-400 py-4 text-center">
                Click any emergency marker, ambulance, vehicle dot, or table row to inspect details.
              </div>
            )}

            {/* Vehicle notification chart */}
            <div className="mt-auto pt-3 border-t border-slate-800">
              <div className="text-xs font-semibold text-slate-300 mb-2">
                Simulated Vehicle Notification Statuses
              </div>
              <div className="h-36">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={notifChartData}>
                    <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 10 }} />
                    <YAxis allowDecimals={false} tick={{ fill: '#94a3b8', fontSize: 10 }} width={24} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderColor: '#334155',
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
          </div>
        </div>

        {/* Live Emergency Cases Table */}
        <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
            <h2 className="font-bold text-sm text-white">Live Emergency Cases</h2>
            <span className="text-xs text-slate-400">{state.cases.length} total records</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-800/60 text-slate-400 uppercase text-[10px]">
                <tr>
                  <th className="px-4 py-3">Case ID</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Victims</th>
                  <th className="px-4 py-3">Incident</th>
                  <th className="px-4 py-3">Ambulance</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {state.cases.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => {
                      setSelectedCase(c);
                      setSelectedAmbulance(null);
                      setSelectedVehicle(null);
                    }}
                    className="hover:bg-slate-800/50 cursor-pointer transition"
                  >
                    <td className="px-4 py-3 font-bold text-red-400">{c.id}</td>
                    <td className="px-4 py-3 text-slate-200 max-w-xs truncate">{c.userLocation}</td>
                    <td className="px-4 py-3">{c.victims}</td>
                    <td className="px-4 py-3 text-slate-400 max-w-xs truncate">{c.description}</td>
                    <td className="px-4 py-3 font-mono text-blue-300">
                      {c.assignedAmbulanceId ?? 'Unassigned'}
                    </td>
                    <td className="px-4 py-3 text-slate-400">
                      {new Date(c.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          c.status === 'Completed'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : c.status === 'NEW'
                              ? 'bg-red-500/20 text-red-300'
                              : 'bg-blue-500/20 text-blue-300'
                        }`}
                      >
                        {c.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Bottom Grid: Govt Hospitals + System Health */}
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5">
            <h2 className="font-bold text-sm text-emerald-400 mb-3 flex items-center gap-2">
              <Building2 className="w-4 h-4" /> Government Hospitals Directory (Verified Only)
            </h2>
            <div className="space-y-2.5">
              {state.hospitals.map((h) => (
                <div
                  key={h.id}
                  className="p-3 rounded-xl bg-slate-800/60 border border-slate-700/70 flex items-start justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-semibold text-white">{h.name}</div>
                    <div className="text-emerald-400 text-[11px]">{h.type}</div>
                    <div className="text-slate-400 text-[11px]">{h.address}</div>
                  </div>
                  <div className="text-right font-mono text-[10px] text-slate-400 shrink-0">
                    {h.lat.toFixed(4)}, {h.lng.toFixed(4)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5">
            <h2 className="font-bold text-sm text-blue-400 mb-3 flex items-center gap-2">
              <Database className="w-4 h-4" /> System Maintenance &amp; Health
            </h2>
            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              {[
                { label: 'Database Mode', value: state.systemHealth.mode, ok: true, icon: Database },
                { label: 'Connected Driver Sessions', value: `${state.systemHealth.connectedDriverSessions} active`, ok: true, icon: Wifi },
                { label: 'Active User Sessions', value: `${state.systemHealth.activeUserSessions} active`, ok: true, icon: Activity },
                { label: 'Map Service', value: state.systemHealth.mapService, ok: true, icon: MapIcon },
                { label: 'Weather Service', value: state.systemHealth.weatherService, ok: true, icon: CloudSun },
                { label: 'Notification Simulation', value: state.systemHealth.notificationSim, ok: true, icon: Radio },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.label}
                    className="p-3.5 rounded-xl bg-slate-800/60 border border-slate-700/70 flex items-center justify-between"
                  >
                    <div>
                      <div className="text-slate-400 text-[11px]">{item.label}</div>
                      <div className="font-semibold text-white mt-0.5">{item.value}</div>
                    </div>
                    <Icon className="w-4 h-4 text-emerald-400" />
                  </div>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-500 mt-4">
              Last synchronized: {new Date(state.systemHealth.lastSyncedAt).toLocaleTimeString()}
            </p>
          </div>
        </div>
      </main>
    </div>
  );
};
