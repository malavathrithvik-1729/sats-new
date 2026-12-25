# sats-new

# Smart Ambulance Traffic Signal System (SATSS)

Three-Device Connected Emergency Response Simulation Platform built with React, TypeScript, Tailwind CSS, Leaflet, Recharts, and Supabase (with automatic real-time BroadcastChannel + localStorage demo fallback).

## Portals

- `/` — Portal Launcher & Live Simulation Overview
- `/user` — User Portal (Mobile-first 108 dialer, voice questionnaire, location confirmation, government hospital map, chatbot, live driver chat)
- `/admin` — Admin Monitoring Portal (Monitoring-only dark command dashboard, live emergency table, central map, ambulance & vehicle notification monitoring, system health)
- `/driver` — Ambulance Driver Portal (Emergency requests, multi-route selection, journey simulation, connected vehicle alerts, weather & road conditions, live user chat)

## Setup

```bash
npm install
npm run dev
```

## Optional Supabase Configuration

Copy `.env.example` to `.env` and add your Supabase credentials, then run `supabase/schema.sql` in your Supabase SQL Editor:

```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

Without `.env` configured, SATSS automatically runs in **Real-Time Demo Mode** using `BroadcastChannel` and `localStorage` so all three portals synchronize live across tabs and windows.
