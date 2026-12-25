import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type {
  Ambulance,
  CaseStatus,
  ChatMessage,
  EmergencyCase,
  RouteOption,
  SATSSState,
  VehicleNotificationStatus,
} from '../types/satss';
import {
  buildRoutesBetween,
  generateVehiclesAlongRoute,
  getNearestGovernmentHospital,
  INITIAL_STATE,
} from '../data/mockData';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

const STORAGE_KEY = 'satss_shared_state_v1';
const CHANNEL_NAME = 'satss_realtime_bus';

interface SATSSContextValue {
  state: SATSSState;
  createEmergencyCase: (input: {
    userLocation: string;
    lat: number;
    lng: number;
    victims: number;
    description: string;
  }) => EmergencyCase;
  acceptCase: (caseId: string, ambulanceId: string) => void;
  selectRoute: (caseId: string, ambulanceId: string, route: RouteOption) => void;
  startJourney: (caseId: string, ambulanceId: string, route: RouteOption) => void;
  updateAmbulancePosition: (
    caseId: string,
    ambulanceId: string,
    lat: number,
    lng: number,
    remainingDistanceKm: number,
    etaMinutes: number,
    status?: CaseStatus
  ) => void;
  updateCaseStatus: (caseId: string, status: CaseStatus) => void;
  updateVehicleNotification: (
    vehicleId: string,
    status: VehicleNotificationStatus
  ) => void;
  sendMessage: (
    caseId: string,
    sender: 'user' | 'driver' | 'system',
    senderName: string,
    text: string
  ) => void;
  resetDemoData: () => void;
  getRoutesForCase: (caseId: string, ambulanceId: string) => RouteOption[];
}

const SATSSContext = createContext<SATSSContextValue | null>(null);

function loadInitialState(): SATSSState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SATSSState;
      if (parsed && Array.isArray(parsed.cases) && Array.isArray(parsed.ambulances)) {
        return {
          ...parsed,
          systemHealth: {
            ...parsed.systemHealth,
            mode: isSupabaseConfigured ? 'Supabase Realtime' : 'Local Real-Time Demo',
            lastSyncedAt: new Date().toISOString(),
          },
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return {
    ...INITIAL_STATE,
    systemHealth: {
      ...INITIAL_STATE.systemHealth,
      mode: isSupabaseConfigured ? 'Supabase Realtime' : 'Local Real-Time Demo',
    },
  };
}

export const SATSSProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<SATSSState>(loadInitialState);

  const persistAndBroadcast = useCallback((next: SATSSState) => {
    const stamped: SATSSState = {
      ...next,
      systemHealth: {
        ...next.systemHealth,
        lastSyncedAt: new Date().toISOString(),
      },
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stamped));
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel(CHANNEL_NAME);
        ch.postMessage({ type: 'STATE_UPDATE', payload: stamped });
        ch.close();
      }
    } catch {
      // ignore
    }
    return stamped;
  }, []);

  const updateState = useCallback(
    (updater: (prev: SATSSState) => SATSSState) => {
      setState((prev) => persistAndBroadcast(updater(prev)));
    },
    [persistAndBroadcast]
  );

  // Listen across browser tabs/windows via BroadcastChannel & storage event
  useEffect(() => {
    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(CHANNEL_NAME);
      channel.onmessage = (event) => {
        if (event.data?.type === 'STATE_UPDATE' && event.data?.payload) {
          setState(event.data.payload as SATSSState);
        }
      };
    }

    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        try {
          setState(JSON.parse(e.newValue) as SATSSState);
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener('storage', onStorage);

    // Optional Supabase Realtime subscription if configured
    let supaChannel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
    if (supabase) {
      supaChannel = supabase
        .channel('satss-public-changes')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'emergency_cases' }, () => {
          // Future hook: pull fresh rows when user links live Supabase DB
        })
        .subscribe();
    }

    return () => {
      channel?.close();
      window.removeEventListener('storage', onStorage);
      if (supaChannel && supabase) {
        supabase.removeChannel(supaChannel);
      }
    };
  }, []);

  const createEmergencyCase = useCallback(
    (input: {
      userLocation: string;
      lat: number;
      lng: number;
      victims: number;
      description: string;
    }): EmergencyCase => {
      const id = `SATSS-${Math.floor(1000 + Math.random() * 9000)}`;
      const now = new Date().toISOString();
      const nearestHospital = getNearestGovernmentHospital(input.lat, input.lng);
      const newCase: EmergencyCase = {
        id,
        userLocation: input.userLocation,
        lat: input.lat,
        lng: input.lng,
        victims: input.victims,
        description: input.description,
        status: 'NEW',
        assignedAmbulanceId: null,
        targetHospitalId: nearestHospital.id,
        selectedRouteId: null,
        createdAt: now,
        updatedAt: now,
      };

      const systemMsg: ChatMessage = {
        id: `MSG-${Date.now()}`,
        caseId: id,
        sender: 'system',
        senderName: 'SATSS Dispatch',
        text: `Emergency case ${id} created. Notifying Admin Portal and available ambulance drivers.`,
        status: 'delivered',
        createdAt: now,
      };

      updateState((prev) => ({
        ...prev,
        cases: [newCase, ...prev.cases],
        messages: [...prev.messages, systemMsg],
      }));

      if (supabase) {
        supabase.from('emergency_cases').insert({
          id: newCase.id,
          user_location: newCase.userLocation,
          lat: newCase.lat,
          lng: newCase.lng,
          victims: newCase.victims,
          description: newCase.description,
          status: newCase.status,
          target_hospital_id: newCase.targetHospitalId,
        }).then(() => {});
      }

      return newCase;
    },
    [updateState]
  );

  const acceptCase = useCallback(
    (caseId: string, ambulanceId: string) => {
      const now = new Date().toISOString();
      updateState((prev) => {
        const amb = prev.ambulances.find((a) => a.id === ambulanceId);
        return {
          ...prev,
          cases: prev.cases.map((c) =>
            c.id === caseId
              ? { ...c, status: 'Assigned', assignedAmbulanceId: ambulanceId, updatedAt: now }
              : c
          ),
          ambulances: prev.ambulances.map((a) =>
            a.id === ambulanceId
              ? { ...a, status: 'busy', assignedCaseId: caseId }
              : a
          ),
          messages: [
            ...prev.messages,
            {
              id: `MSG-${Date.now()}`,
              caseId,
              sender: 'system',
              senderName: 'SATSS Dispatch',
              text: `${amb?.driverName ?? 'Driver'} (${ambulanceId}) accepted the emergency case and is selecting the optimal route.`,
              status: 'delivered',
              createdAt: now,
            },
          ],
        };
      });
    },
    [updateState]
  );

  const selectRoute = useCallback(
    (caseId: string, ambulanceId: string, route: RouteOption) => {
      const now = new Date().toISOString();
      const vehiclesAlong = generateVehiclesAlongRoute(route, ambulanceId, caseId);
      updateState((prev) => ({
        ...prev,
        cases: prev.cases.map((c) =>
          c.id === caseId
            ? {
                ...c,
                selectedRouteId: route.id,
                status: c.status === 'Assigned' ? 'Route selected' : c.status,
                remainingDistanceKm: route.distanceKm,
                etaMinutes: route.estimatedMinutes,
                updatedAt: now,
              }
            : c
        ),
        ambulances: prev.ambulances.map((a) =>
          a.id === ambulanceId
            ? { ...a, currentRouteId: route.id, etaMinutes: route.estimatedMinutes }
            : a
        ),
        vehicles: [
          ...prev.vehicles.filter((v) => v.caseId !== caseId),
          ...vehiclesAlong,
        ],
      }));
    },
    [updateState]
  );

  const startJourney = useCallback(
    (caseId: string, ambulanceId: string, route: RouteOption) => {
      const now = new Date().toISOString();
      updateState((prev) => {
        const existingVehicles = prev.vehicles.filter((v) => v.caseId === caseId);
        const targetVehicles =
          existingVehicles.length > 0
            ? existingVehicles
            : generateVehiclesAlongRoute(route, ambulanceId, caseId);

        const notifiedVehicles = targetVehicles.map((v) => ({
          ...v,
          notificationStatus:
            v.notificationStatus === 'Not connected'
              ? ('Not connected' as const)
              : ('Sent' as const),
          notificationTime: v.notificationStatus === 'Not connected' ? null : now,
        }));

        return {
          ...prev,
          cases: prev.cases.map((c) =>
            c.id === caseId
              ? {
                  ...c,
                  selectedRouteId: route.id,
                  status: 'Journey started',
                  remainingDistanceKm: route.distanceKm,
                  etaMinutes: route.estimatedMinutes,
                  updatedAt: now,
                }
              : c
          ),
          ambulances: prev.ambulances.map((a) =>
            a.id === ambulanceId
              ? { ...a, status: 'busy', currentRouteId: route.id, etaMinutes: route.estimatedMinutes }
              : a
          ),
          vehicles: [
            ...prev.vehicles.filter((v) => v.caseId !== caseId),
            ...notifiedVehicles,
          ],
          messages: [
            ...prev.messages,
            {
              id: `MSG-${Date.now()}`,
              caseId,
              sender: 'system',
              senderName: 'SATSS Dispatch',
              text: `Ambulance ${ambulanceId} started journey on ${route.name}. Simulated vehicle alerts sent to ${
                notifiedVehicles.filter((v) => v.notificationStatus === 'Sent').length
              } vehicles.`,
              status: 'delivered',
              createdAt: now,
            },
          ],
        };
      });
    },
    [updateState]
  );

  const updateAmbulancePosition = useCallback(
    (
      caseId: string,
      ambulanceId: string,
      lat: number,
      lng: number,
      remainingDistanceKm: number,
      etaMinutes: number,
      status?: CaseStatus
    ) => {
      const now = new Date().toISOString();
      updateState((prev) => ({
        ...prev,
        ambulances: prev.ambulances.map((a) =>
          a.id === ambulanceId ? { ...a, lat, lng, etaMinutes } : a
        ),
        cases: prev.cases.map((c) =>
          c.id === caseId
            ? {
                ...c,
                remainingDistanceKm,
                etaMinutes,
                status: status ?? c.status,
                updatedAt: now,
              }
            : c
        ),
      }));
    },
    [updateState]
  );

  const updateCaseStatus = useCallback(
    (caseId: string, status: CaseStatus) => {
      const now = new Date().toISOString();
      updateState((prev) => {
        const target = prev.cases.find((c) => c.id === caseId);
        const ambId = target?.assignedAmbulanceId;
        return {
          ...prev,
          cases: prev.cases.map((c) =>
            c.id === caseId ? { ...c, status, updatedAt: now } : c
          ),
          ambulances:
            status === 'Completed' && ambId
              ? prev.ambulances.map((a) =>
                  a.id === ambId
                    ? { ...a, status: 'available', assignedCaseId: null, currentRouteId: null, etaMinutes: null }
                    : a
                )
              : prev.ambulances,
          messages: [
            ...prev.messages,
            {
              id: `MSG-${Date.now()}`,
              caseId,
              sender: 'system',
              senderName: 'SATSS Status',
              text: `Case ${caseId} status updated to: ${status}.`,
              status: 'delivered',
              createdAt: now,
            },
          ],
        };
      });
    },
    [updateState]
  );

  const updateVehicleNotification = useCallback(
    (vehicleId: string, status: VehicleNotificationStatus) => {
      const now = new Date().toISOString();
      updateState((prev) => ({
        ...prev,
        vehicles: prev.vehicles.map((v) =>
          v.id === vehicleId
            ? {
                ...v,
                notificationStatus: status,
                notificationTime: v.notificationTime ?? now,
                ackTime: status === 'Acknowledged' ? now : v.ackTime,
              }
            : v
        ),
      }));
    },
    [updateState]
  );

  const sendMessage = useCallback(
    (caseId: string, sender: 'user' | 'driver' | 'system', senderName: string, text: string) => {
      if (!text.trim()) return;
      const now = new Date().toISOString();
      const msg: ChatMessage = {
        id: `MSG-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        caseId,
        sender,
        senderName,
        text: text.trim(),
        status: 'delivered',
        createdAt: now,
      };
      updateState((prev) => ({
        ...prev,
        messages: [...prev.messages, msg],
      }));
    },
    [updateState]
  );

  const resetDemoData = useCallback(() => {
    updateState(() => ({
      ...INITIAL_STATE,
      systemHealth: {
        ...INITIAL_STATE.systemHealth,
        mode: isSupabaseConfigured ? 'Supabase Realtime' : 'Local Real-Time Demo',
        lastSyncedAt: new Date().toISOString(),
      },
    }));
  }, [updateState]);

  const getRoutesForCase = useCallback(
    (caseId: string, ambulanceId: string): RouteOption[] => {
      const c = state.cases.find((item) => item.id === caseId);
      const a = state.ambulances.find((item) => item.id === ambulanceId);
      if (!c || !a) return [];
      return buildRoutesBetween([a.lat, a.lng], [c.lat, c.lng]);
    },
    [state.cases, state.ambulances]
  );

  return (
    <SATSSContext.Provider
      value={{
        state,
        createEmergencyCase,
        acceptCase,
        selectRoute,
        startJourney,
        updateAmbulancePosition,
        updateCaseStatus,
        updateVehicleNotification,
        sendMessage,
        resetDemoData,
        getRoutesForCase,
      }}
    >
      {children}
    </SATSSContext.Provider>
  );
};

export function useSATSS(): SATSSContextValue {
  const ctx = useContext(SATSSContext);
  if (!ctx) throw new Error('useSATSS must be used inside SATSSProvider');
  return ctx;
}

export function getAmbulanceById(ambulances: Ambulance[], id: string | null): Ambulance | undefined {
  if (!id) return undefined;
  return ambulances.find((a) => a.id === id);
}
