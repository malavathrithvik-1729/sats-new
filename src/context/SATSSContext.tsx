import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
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
import {
  mapAmbulanceRow,
  mapCaseRow,
  mapHospitalRow,
  mapMessageRow,
  mapVehicleRow,
  removeById,
  upsertById,
} from '../lib/satssDb';

const STORAGE_KEY = 'satss_shared_state_v1';
const CHANNEL_NAME = 'satss_realtime_bus';

export type ConnectionState = 'Connecting' | 'Connected' | 'Reconnecting' | 'Offline' | 'Local Demo';

interface SATSSContextValue {
  state: SATSSState;
  connectionState: ConnectionState;
  lastError: string | null;
  clearError: () => void;
  refreshFromSupabase: () => Promise<void>;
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
  clearAllCases: () => Promise<void>;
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
  const [connectionState, setConnectionState] = useState<ConnectionState>(
    isSupabaseConfigured ? 'Connecting' : 'Local Demo'
  );
  const [lastError, setLastError] = useState<string | null>(null);
  const lastGpsPushRef = useRef<number>(0);

  const clearError = useCallback(() => setLastError(null), []);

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
      if (!isSupabaseConfigured && typeof BroadcastChannel !== 'undefined') {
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

  // Pull complete live snapshot from Supabase PostgreSQL
  const refreshFromSupabase = useCallback(async () => {
    if (!supabase) return;
    try {
      const [hospRes, ambRes, caseRes, vehRes, msgRes] = await Promise.all([
        supabase.from('hospitals').select('*').eq('is_government', true),
        supabase.from('ambulances').select('*').order('id'),
        supabase.from('emergency_cases').select('*').order('created_at', { ascending: false }),
        supabase.from('vehicles').select('*'),
        supabase.from('messages').select('*').order('created_at', { ascending: true }),
      ]);

      const firstErr =
        hospRes.error || ambRes.error || caseRes.error || vehRes.error || msgRes.error;
      if (firstErr) {
        setLastError(`Supabase sync error: ${firstErr.message}`);
        return;
      }

      setState((prev) =>
        persistAndBroadcast({
          ...prev,
          hospitals:
            hospRes.data && hospRes.data.length > 0
              ? hospRes.data.map(mapHospitalRow)
              : prev.hospitals,
          ambulances:
            ambRes.data && ambRes.data.length > 0
              ? ambRes.data.map(mapAmbulanceRow)
              : prev.ambulances,
          cases: caseRes.data ? caseRes.data.map(mapCaseRow) : prev.cases,
          vehicles: vehRes.data ? vehRes.data.map(mapVehicleRow) : prev.vehicles,
          messages: msgRes.data ? msgRes.data.map(mapMessageRow) : prev.messages,
          systemHealth: {
            ...prev.systemHealth,
            databaseConnected: true,
            mode: 'Supabase Realtime',
            lastSyncedAt: new Date().toISOString(),
          },
        })
      );
      setLastError(null);
    } catch (err: any) {
      setLastError(err?.message ?? 'Failed to fetch data from Supabase');
    }
  }, [persistAndBroadcast]);

  // Real-time subscriptions: Supabase Realtime (cross-device) + BroadcastChannel (local fallback)
  useEffect(() => {
    let channel: BroadcastChannel | null = null;
    if (!isSupabaseConfigured && typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(CHANNEL_NAME);
      channel.onmessage = (event) => {
        if (event.data?.type === 'STATE_UPDATE' && event.data?.payload) {
          setState(event.data.payload as SATSSState);
        }
      };
    }

    const onStorage = (e: StorageEvent) => {
      if (!isSupabaseConfigured && e.key === STORAGE_KEY && e.newValue) {
        try {
          setState(JSON.parse(e.newValue) as SATSSState);
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener('storage', onStorage);

    let supaChannel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
    if (supabase) {
      setConnectionState('Connecting');
      refreshFromSupabase();

      supaChannel = supabase
        .channel('satss-live-sync')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'emergency_cases' },
          (payload) => {
            if (payload.eventType === 'DELETE') {
              const oldId = (payload.old as any)?.id;
              if (oldId) updateState((p) => ({ ...p, cases: removeById(p.cases, oldId) }));
            } else {
              const mapped = mapCaseRow(payload.new);
              updateState((p) => {
                const exists = p.cases.some((c) => c.id === mapped.id);
                return {
                  ...p,
                  cases: exists
                    ? p.cases.map((c) => (c.id === mapped.id ? mapped : c))
                    : [mapped, ...p.cases],
                };
              });
            }
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'ambulances' },
          (payload) => {
            if (payload.eventType === 'DELETE') {
              const oldId = (payload.old as any)?.id;
              if (oldId) updateState((p) => ({ ...p, ambulances: removeById(p.ambulances, oldId) }));
            } else {
              const mapped = mapAmbulanceRow(payload.new);
              updateState((p) => ({ ...p, ambulances: upsertById(p.ambulances, mapped) }));
            }
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'vehicles' },
          (payload) => {
            if (payload.eventType === 'DELETE') {
              const oldId = (payload.old as any)?.id;
              if (oldId) updateState((p) => ({ ...p, vehicles: removeById(p.vehicles, oldId) }));
            } else {
              const mapped = mapVehicleRow(payload.new);
              updateState((p) => ({ ...p, vehicles: upsertById(p.vehicles, mapped) }));
            }
          }
        )
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'messages' },
          (payload) => {
            const mapped = mapMessageRow(payload.new);
            updateState((p) => {
              if (p.messages.some((m) => m.id === mapped.id)) return p;
              return { ...p, messages: [...p.messages, mapped] };
            });
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'hospitals' },
          (payload) => {
            if (payload.eventType === 'DELETE') return;
            if (!(payload.new as any)?.is_government) return;
            const mapped = mapHospitalRow(payload.new);
            updateState((p) => ({ ...p, hospitals: upsertById(p.hospitals, mapped) }));
          }
        )
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            setConnectionState('Connected');
          } else if (status === 'TIMED_OUT' || status === 'CHANNEL_ERROR') {
            setConnectionState('Reconnecting');
            setLastError('Supabase Realtime connection interrupted. Retrying...');
          } else if (status === 'CLOSED') {
            setConnectionState('Offline');
          }
        });
    }

    return () => {
      channel?.close();
      window.removeEventListener('storage', onStorage);
      if (supaChannel && supabase) {
        supabase.removeChannel(supaChannel);
      }
    };
  }, [refreshFromSupabase, updateState]);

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
        id: `MSG-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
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
        supabase
          .from('emergency_cases')
          .insert({
            id: newCase.id,
            user_location: newCase.userLocation,
            lat: newCase.lat,
            lng: newCase.lng,
            victims: newCase.victims,
            description: newCase.description,
            status: newCase.status,
            target_hospital_id: newCase.targetHospitalId,
            created_at: now,
            updated_at: now,
          })
          .then(({ error }) => {
            if (error) {
              setLastError(`Failed to save emergency case: ${error.message}`);
            } else {
              supabase?.from('messages').insert({
                id: systemMsg.id,
                case_id: systemMsg.caseId,
                sender: systemMsg.sender,
                sender_name: systemMsg.senderName,
                text: systemMsg.text,
                status: systemMsg.status,
                created_at: systemMsg.createdAt,
              });
            }
          });
      }

      return newCase;
    },
    [updateState]
  );

  const acceptCase = useCallback(
    (caseId: string, ambulanceId: string) => {
      const now = new Date().toISOString();
      const amb = state.ambulances.find((a) => a.id === ambulanceId);
      const sysMsg: ChatMessage = {
        id: `MSG-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        caseId,
        sender: 'system',
        senderName: 'SATSS Dispatch',
        text: `${amb?.driverName ?? 'Driver'} (${ambulanceId}) accepted the emergency case and is selecting the optimal route.`,
        status: 'delivered',
        createdAt: now,
      };

      if (supabase) {
        // Conditional update prevents two drivers from claiming the same case
        supabase
          .from('emergency_cases')
          .update({
            status: 'Assigned',
            assigned_ambulance_id: ambulanceId,
            updated_at: now,
          })
          .eq('id', caseId)
          .eq('status', 'NEW')
          .is('assigned_ambulance_id', null)
          .select()
          .then(({ data, error }) => {
            if (error) {
              setLastError(`Could not accept case: ${error.message}`);
              return;
            }
            if (!data || data.length === 0) {
              setLastError('This case was already accepted by another driver.');
              refreshFromSupabase();
              return;
            }
            supabase
              ?.from('ambulances')
              .update({ status: 'busy', assigned_case_id: caseId })
              .eq('id', ambulanceId)
              .then(({ error: ambErr }) => {
                if (ambErr) setLastError(`Failed to update ambulance status: ${ambErr.message}`);
              });
            supabase?.from('messages').insert({
              id: sysMsg.id,
              case_id: sysMsg.caseId,
              sender: sysMsg.sender,
              sender_name: sysMsg.senderName,
              text: sysMsg.text,
              status: sysMsg.status,
              created_at: sysMsg.createdAt,
            });
          });
      }

      updateState((prev) => ({
        ...prev,
        cases: prev.cases.map((c) =>
          c.id === caseId
            ? { ...c, status: 'Assigned', assignedAmbulanceId: ambulanceId, updatedAt: now }
            : c
        ),
        ambulances: prev.ambulances.map((a) =>
          a.id === ambulanceId ? { ...a, status: 'busy', assignedCaseId: caseId } : a
        ),
        messages: [...prev.messages, sysMsg],
      }));
    },
    [state.ambulances, refreshFromSupabase, updateState]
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
        vehicles: [...prev.vehicles.filter((v) => v.caseId !== caseId), ...vehiclesAlong],
      }));

      if (supabase) {
        supabase
          .from('emergency_cases')
          .update({
            selected_route_id: route.id,
            selected_route_name: route.name,
            status: 'Route selected',
            remaining_distance_km: route.distanceKm,
            eta_minutes: route.estimatedMinutes,
            updated_at: now,
          })
          .eq('id', caseId)
          .then(({ error }) => {
            if (error) setLastError(`Failed to persist route: ${error.message}`);
          });

        supabase
          .from('ambulances')
          .update({ current_route_id: route.id, eta_minutes: route.estimatedMinutes })
          .eq('id', ambulanceId)
          .then(() => {});

        supabase
          .from('vehicles')
          .delete()
          .eq('case_id', caseId)
          .then(() => {
            supabase?.from('vehicles').insert(
              vehiclesAlong.map((v) => ({
                id: v.id,
                lat: v.lat,
                lng: v.lng,
                route_id: v.routeId,
                notification_status: v.notificationStatus,
                notification_time: v.notificationTime,
                ack_time: v.ackTime,
                ambulance_id: v.ambulanceId,
                case_id: v.caseId,
              }))
            );
          });
      }
    },
    [updateState]
  );

  const startJourney = useCallback(
    (caseId: string, ambulanceId: string, route: RouteOption) => {
      const now = new Date().toISOString();
      const existingVehicles = state.vehicles.filter((v) => v.caseId === caseId);
      const targetVehicles =
        existingVehicles.length > 0
          ? existingVehicles
          : generateVehiclesAlongRoute(route, ambulanceId, caseId);

      const notifiedVehicles = targetVehicles.map((v) => ({
        ...v,
        notificationStatus:
          v.notificationStatus === 'Not connected' ? ('Not connected' as const) : ('Sent' as const),
        notificationTime: v.notificationStatus === 'Not connected' ? null : now,
      }));

      const sysMsg: ChatMessage = {
        id: `MSG-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        caseId,
        sender: 'system',
        senderName: 'SATSS Dispatch',
        text: `Ambulance ${ambulanceId} started journey on ${route.name}. Simulated vehicle alerts sent to ${
          notifiedVehicles.filter((v) => v.notificationStatus === 'Sent').length
        } vehicles.`,
        status: 'delivered',
        createdAt: now,
      };

      updateState((prev) => ({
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
        vehicles: [...prev.vehicles.filter((v) => v.caseId !== caseId), ...notifiedVehicles],
        messages: [...prev.messages, sysMsg],
      }));

      if (supabase) {
        supabase
          .from('emergency_cases')
          .update({
            status: 'Journey started',
            selected_route_id: route.id,
            remaining_distance_km: route.distanceKm,
            eta_minutes: route.estimatedMinutes,
            updated_at: now,
          })
          .eq('id', caseId)
          .then(({ error }) => {
            if (error) setLastError(`Failed to start journey: ${error.message}`);
          });

        supabase
          .from('vehicles')
          .upsert(
            notifiedVehicles.map((v) => ({
              id: v.id,
              lat: v.lat,
              lng: v.lng,
              route_id: v.routeId,
              notification_status: v.notificationStatus,
              notification_time: v.notificationTime,
              ack_time: v.ackTime,
              ambulance_id: v.ambulanceId,
              case_id: v.caseId,
            }))
          )
          .then(({ error }) => {
            if (error) setLastError(`Failed to update vehicle alerts: ${error.message}`);
          });

        supabase.from('messages').insert({
          id: sysMsg.id,
          case_id: sysMsg.caseId,
          sender: sysMsg.sender,
          sender_name: sysMsg.senderName,
          text: sysMsg.text,
          status: sysMsg.status,
          created_at: sysMsg.createdAt,
        });
      }
    },
    [state.vehicles, updateState]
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

      // Throttle GPS writes to Supabase (at most once per 1.2s)
      const nowMs = Date.now();
      if (supabase && nowMs - lastGpsPushRef.current > 1200) {
        lastGpsPushRef.current = nowMs;
        supabase
          .from('ambulances')
          .update({ lat, lng, eta_minutes: etaMinutes })
          .eq('id', ambulanceId)
          .then(() => {});
        const caseUpdate: Record<string, unknown> = {
          remaining_distance_km: remainingDistanceKm,
          eta_minutes: etaMinutes,
          updated_at: now,
        };
        if (status) caseUpdate.status = status;
        supabase.from('emergency_cases').update(caseUpdate).eq('id', caseId).then(() => {});
      }
    },
    [updateState]
  );

  const updateCaseStatus = useCallback(
    (caseId: string, status: CaseStatus) => {
      const now = new Date().toISOString();
      const target = state.cases.find((c) => c.id === caseId);
      const ambId = target?.assignedAmbulanceId;
      const sysMsg: ChatMessage = {
        id: `MSG-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        caseId,
        sender: 'system',
        senderName: 'SATSS Status',
        text: `Case ${caseId} status updated to: ${status}.`,
        status: 'delivered',
        createdAt: now,
      };

      updateState((prev) => ({
        ...prev,
        cases: prev.cases.map((c) => (c.id === caseId ? { ...c, status, updatedAt: now } : c)),
        ambulances:
          status === 'Completed' && ambId
            ? prev.ambulances.map((a) => {
                if (a.id !== ambId) return a;
                const base = INITIAL_STATE.ambulances.find((b) => b.id === ambId);
                return {
                  ...a,
                  status: 'available',
                  assignedCaseId: null,
                  currentRouteId: null,
                  etaMinutes: null,
                  lat: base ? base.lat : a.lat,
                  lng: base ? base.lng : a.lng,
                };
              })
            : prev.ambulances,
        messages: [...prev.messages, sysMsg],
      }));

      if (supabase) {
        supabase
          .from('emergency_cases')
          .update({ status, updated_at: now })
          .eq('id', caseId)
          .then(({ error }) => {
            if (error) setLastError(`Failed to update case status: ${error.message}`);
          });
        if (status === 'Completed' && ambId) {
          const base = INITIAL_STATE.ambulances.find((b) => b.id === ambId);
          const resetPayload: Record<string, unknown> = {
            status: 'available',
            assigned_case_id: null,
            current_route_id: null,
            eta_minutes: null,
          };
          if (base) {
            resetPayload.lat = base.lat;
            resetPayload.lng = base.lng;
          }
          supabase
            .from('ambulances')
            .update(resetPayload)
            .eq('id', ambId)
            .then(() => {});
        }
        supabase.from('messages').insert({
          id: sysMsg.id,
          case_id: sysMsg.caseId,
          sender: sysMsg.sender,
          sender_name: sysMsg.senderName,
          text: sysMsg.text,
          status: sysMsg.status,
          created_at: sysMsg.createdAt,
        });
      }
    },
    [state.cases, updateState]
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

      if (supabase) {
        const updatePayload: Record<string, unknown> = { notification_status: status };
        if (status === 'Acknowledged') updatePayload.ack_time = now;
        supabase.from('vehicles').update(updatePayload).eq('id', vehicleId).then(() => {});
      }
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

      if (supabase) {
        supabase
          .from('messages')
          .insert({
            id: msg.id,
            case_id: msg.caseId,
            sender: msg.sender,
            sender_name: msg.senderName,
            text: msg.text,
            status: msg.status,
            created_at: msg.createdAt,
          })
          .then(({ error }) => {
            if (error) setLastError(`Failed to send message: ${error.message}`);
          });
      }
    },
    [updateState]
  );

  const clearAllCases = useCallback(async () => {
    if (supabase) {
      await supabase.from('messages').delete().neq('id', '');
      await supabase.from('vehicles').delete().neq('id', '');
      await supabase.from('emergency_cases').delete().neq('id', '');
      await supabase
        .from('ambulances')
        .update({
          status: 'available',
          assigned_case_id: null,
          current_route_id: null,
          eta_minutes: null,
        })
        .neq('id', '');
    }
    updateState((prev) => ({
      ...prev,
      cases: [],
      vehicles: [],
      messages: [],
      ambulances: prev.ambulances.map((a) => ({
        ...a,
        status: 'available',
        assignedCaseId: null,
        currentRouteId: null,
        etaMinutes: null,
      })),
    }));
  }, [updateState]);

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
        connectionState,
        lastError,
        clearError,
        refreshFromSupabase,
        createEmergencyCase,
        acceptCase,
        selectRoute,
        startJourney,
        updateAmbulancePosition,
        updateCaseStatus,
        updateVehicleNotification,
        sendMessage,
        resetDemoData,
        clearAllCases,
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
