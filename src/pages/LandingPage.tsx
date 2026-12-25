import React from 'react';
import { Link } from 'react-router-dom';
import {
  PhoneCall,
  MonitorCheck,
  Ambulance,
  Radio,
  ShieldCheck,
  RotateCcw,
  ArrowRight,
  Database,
} from 'lucide-react';
import { useSATSS } from '../context/SATSSContext';

export const LandingPage: React.FC = () => {
  const { state, resetDemoData } = useSATSS();
  const activeCases = state.cases.filter((c) => c.status !== 'Completed').length;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950 text-white">
      <div className="max-w-6xl mx-auto px-6 py-12">
        {/* Top bar */}
        <header className="flex flex-wrap items-center justify-between gap-4 mb-12">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-red-600 flex items-center justify-center shadow-lg shadow-red-600/30">
              <Radio className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">SATSS Platform</h1>
              <p className="text-xs text-slate-400">Smart Ambulance Traffic Signal System</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-2 text-xs font-medium px-3 py-1.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              <Database className="w-3.5 h-3.5" />
              {state.systemHealth.mode}
            </span>
            <button
              onClick={resetDemoData}
              className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Demo
            </button>
          </div>
        </header>

        {/* Hero */}
        <div className="max-w-3xl mb-12">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300 bg-amber-500/10 border border-amber-400/20 px-3 py-1 rounded-full mb-4">
            <ShieldCheck className="w-3.5 h-3.5" />
            Educational Simulation — No Real Emergency Calls
          </div>
          <h2 className="text-4xl sm:text-5xl font-extrabold leading-tight mb-4">
            Three-Device Connected Emergency Response Platform
          </h2>
          <p className="text-slate-300 text-base sm:text-lg leading-relaxed">
            Open each portal in separate browser tabs or devices to experience real-time synchronization:
            a user dials <strong>108</strong>, the <strong>Admin</strong> monitors centrally, and the{' '}
            <strong>Ambulance Driver</strong> selects a route to trigger simulated vehicle signal alerts.
          </p>
        </div>

        {/* Live Status Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-10">
          {[
            { label: 'Active Cases', value: activeCases, color: 'text-red-400' },
            { label: 'Total Cases', value: state.cases.length, color: 'text-blue-400' },
            {
              label: 'Available Ambulances',
              value: state.ambulances.filter((a) => a.status === 'available').length,
              color: 'text-emerald-400',
            },
            { label: 'Govt. Hospitals', value: state.hospitals.length, color: 'text-amber-300' },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl bg-white/5 border border-white/10 p-4 backdrop-blur"
            >
              <div className={`text-2xl font-bold ${stat.color}`}>{stat.value}</div>
              <div className="text-xs text-slate-400 mt-0.5">{stat.label}</div>
            </div>
          ))}
        </div>

        {/* Three Portal Cards */}
        <div className="grid md:grid-cols-3 gap-6">
          <Link
            to="/user"
            className="group rounded-3xl bg-white text-slate-900 p-7 shadow-2xl border border-slate-200 hover:-translate-y-1 transition flex flex-col justify-between"
          >
            <div>
              <div className="w-12 h-12 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center mb-5">
                <PhoneCall className="w-6 h-6" />
              </div>
              <div className="text-xs font-bold uppercase tracking-wider text-red-600 mb-1">/user</div>
              <h3 className="text-xl font-bold mb-2">User Portal</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Mobile-first smartphone 108 dialer, 3-question voice/text emergency questionnaire,
                location confirmation, government hospitals map, chatbot &amp; live driver chat.
              </p>
            </div>
            <div className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-red-600 group-hover:gap-3 transition-all">
              Launch User Portal <ArrowRight className="w-4 h-4" />
            </div>
          </Link>

          <Link
            to="/admin"
            className="group rounded-3xl bg-slate-900 text-white p-7 shadow-2xl border border-blue-500/30 hover:-translate-y-1 transition flex flex-col justify-between"
          >
            <div>
              <div className="w-12 h-12 rounded-2xl bg-blue-500/20 text-blue-400 flex items-center justify-center mb-5">
                <MonitorCheck className="w-6 h-6" />
              </div>
              <div className="text-xs font-bold uppercase tracking-wider text-blue-400 mb-1">/admin</div>
              <h3 className="text-xl font-bold mb-2">Admin Monitoring</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Monitoring-only central command dashboard with live emergency table, geographic map,
                ambulance tracking, simulated vehicle alerts, and system health metrics.
              </p>
            </div>
            <div className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-blue-400 group-hover:gap-3 transition-all">
              Launch Admin Portal <ArrowRight className="w-4 h-4" />
            </div>
          </Link>

          <Link
            to="/driver"
            className="group rounded-3xl bg-white text-slate-900 p-7 shadow-2xl border border-slate-200 hover:-translate-y-1 transition flex flex-col justify-between"
          >
            <div>
              <div className="w-12 h-12 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center mb-5">
                <Ambulance className="w-6 h-6" />
              </div>
              <div className="text-xs font-bold uppercase tracking-wider text-blue-600 mb-1">/driver</div>
              <h3 className="text-xl font-bold mb-2">Ambulance Driver</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Receive emergency requests, compare 3 alternative routes, trigger simulated vehicle
                notifications, animate journey, check weather &amp; road conditions, and chat live.
              </p>
            </div>
            <div className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-blue-600 group-hover:gap-3 transition-all">
              Launch Driver Portal <ArrowRight className="w-4 h-4" />
            </div>
          </Link>
        </div>

        <footer className="mt-12 pt-6 border-t border-white/10 text-xs text-slate-400 flex flex-wrap justify-between gap-2">
          <span>SATSS — Educational Simulation Platform</span>
          <span>Powered by React, TypeScript, Tailwind CSS, Leaflet &amp; Supabase Realtime</span>
        </footer>
      </div>
    </div>
  );
};
