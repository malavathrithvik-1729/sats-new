import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Phone,
  Delete,
  Mic,
  Volume2,
  MapPin,
  CheckCircle2,
  ArrowLeft,
  ArrowRight,
  Building2,
  Ambulance as AmbulanceIcon,
  ShieldAlert,
  Navigation,
  Clock,
  Star,
} from 'lucide-react';
import { useSATSS, getAmbulanceById } from '../context/SATSSContext';
import { calculateDistanceKm, DEFAULT_CENTER } from '../data/mockData';
import { SATSSMap } from '../components/SATSSMap';
import { CaseChatPanel } from '../components/CaseChatPanel';
import { UserChatbot } from '../components/UserChatbot';

type Step = 'dialer' | 'calling' | 'questions' | 'location' | 'summary' | 'active';

const QUESTIONS = [
  {
    id: 'location',
    title: 'WHERE ARE YOU?',
    prompt: 'Please describe your current location or nearest landmark.',
    placeholder: 'e.g., Near Kamareddy Bus Stand Circle / Nizamsagar Road',
  },
  {
    id: 'victims',
    title: 'HOW MANY VICTIMS ARE THERE?',
    prompt: 'How many people require emergency assistance?',
    placeholder: 'e.g., 2',
  },
  {
    id: 'incident',
    title: 'HOW DID THE INCIDENT HAPPEN?',
    prompt: 'Briefly describe what happened.',
    placeholder: 'e.g., Car collision with a two-wheeler at the junction',
  },
] as const;

export const UserPortal: React.FC = () => {
  const { state, createEmergencyCase } = useSATSS();

  const [step, setStep] = useState<Step>('dialer');
  const [dialed, setDialed] = useState('');
  const [dialError, setDialError] = useState('');

  const [qIndex, setQIndex] = useState(0);
  const [answers, setAnswers] = useState({ location: '', victims: '1', incident: '' });
  const [isListening, setIsListening] = useState(false);
  const [speechNotice, setSpeechNotice] = useState('');

  const [coords, setCoords] = useState<{ lat: number; lng: number }>({
    lat: DEFAULT_CENTER[0] + 0.008,
    lng: DEFAULT_CENTER[1] - 0.005,
  });
  const [geoStatus, setGeoStatus] = useState('Tap "Detect My GPS" or click the map to set location.');
  const [activeCaseId, setActiveCaseId] = useState<string | null>(null);

  const activeCase = activeCaseId
    ? state.cases.find((c) => c.id === activeCaseId) ?? null
    : null;
  const assignedAmbulance = activeCase
    ? getAmbulanceById(state.ambulances, activeCase.assignedAmbulanceId)
    : undefined;

  // Speak current question when entering questionnaire or advancing
  const speakQuestion = (idx: number) => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const q = QUESTIONS[idx];
      const utter = new SpeechSynthesisUtterance(`${q.title}. ${q.prompt}`);
      utter.rate = 0.98;
      window.speechSynthesis.speak(utter);
    }
  };

  useEffect(() => {
    if (step === 'questions') {
      speakQuestion(qIndex);
    }
  }, [step, qIndex]);

  const handleDialDigit = (d: string) => {
    setDialError('');
    if (dialed.length < 10) setDialed((prev) => prev + d);
  };

  const handleCall = () => {
    if (dialed !== '108') {
      setDialError('Please dial 108 to start the simulated emergency call.');
      return;
    }
    setStep('calling');
    setTimeout(() => {
      setStep('questions');
    }, 2200);
  };

  const handleRecordVoice = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: any; webkitSpeechRecognition?: any })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: any }).webkitSpeechRecognition;

    if (!SpeechRec) {
      setSpeechNotice('Speech recognition unavailable in this browser. Please type your response.');
      return;
    }

    setSpeechNotice('Listening... speak clearly.');
    setIsListening(true);
    const recognition = new SpeechRec();
    recognition.lang = 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      const key = QUESTIONS[qIndex].id;
      setAnswers((prev) => ({ ...prev, [key]: transcript }));
      setSpeechNotice('Transcribed! Please review or edit before continuing.');
      setIsListening(false);
    };
    recognition.onerror = () => {
      setSpeechNotice('Could not capture audio. You can retry or type below.');
      setIsListening(false);
    };
    recognition.onend = () => {
      setIsListening(false);
    };
    recognition.start();
  };

  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      setGeoStatus('Geolocation not supported. Click the map to pick location manually.');
      return;
    }
    setGeoStatus('Requesting location permission...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGeoStatus('GPS location confirmed from browser.');
      },
      () => {
        setGeoStatus('Location permission denied. Using manual map selection fallback.');
      }
    );
  };

  const handleConfirmEmergency = () => {
    const parsedVictims = Math.max(1, parseInt(answers.victims.replace(/\D/g, ''), 10) || 1);
    const created = createEmergencyCase({
      userLocation: answers.location.trim() || 'Kamareddy Central Zone',
      lat: coords.lat,
      lng: coords.lng,
      victims: parsedVictims,
      description: answers.incident.trim() || 'Emergency reported via 108 simulation.',
    });
    setActiveCaseId(created.id);
    setStep('active');
  };

  const currentQuestion = QUESTIONS[qIndex];
  const currentAnswerKey = currentQuestion.id;

  const sortedHospitals = [...state.hospitals]
    .map((h) => ({
      ...h,
      distance: calculateDistanceKm(
        activeCase?.lat ?? coords.lat,
        activeCase?.lng ?? coords.lng,
        h.lat,
        h.lng
      ),
    }))
    .sort((a, b) => a.distance - b.distance);

  const sortedAmbulances = [...state.ambulances]
    .filter((a) => a.status !== 'offline')
    .map((a) => ({
      ...a,
      distance: calculateDistanceKm(
        activeCase?.lat ?? coords.lat,
        activeCase?.lng ?? coords.lng,
        a.lat,
        a.lng
      ),
    }))
    .sort((a, b) => a.distance - b.distance);

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 pb-20">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="p-2 rounded-xl hover:bg-slate-100 text-slate-600 transition"
              title="Back to Portal Launcher"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1 className="font-bold text-base text-slate-900 flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-red-600" />
                SATSS User Portal
              </h1>
              <p className="text-[11px] text-slate-500">108 Emergency Response Simulation</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              to="/admin"
              className="text-xs font-medium px-2.5 py-1.5 rounded-lg bg-slate-900 text-white hover:bg-slate-800"
            >
              Admin
            </Link>
            <Link
              to="/driver"
              className="text-xs font-medium px-2.5 py-1.5 rounded-lg bg-blue-600 text-white hover:bg-blue-700"
            >
              Driver
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-6">
        {/* Simulation banner */}
        <div className="mb-5 rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-xs text-amber-800 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0 text-amber-600" />
          <span>
            <strong>Simulation Notice:</strong> This is an educational demo. Dialing 108 does not place a real phone call.
          </span>
        </div>

        {/* STEP 1: Smartphone Dialer */}
        {step === 'dialer' && (
          <div className="max-w-sm mx-auto bg-white rounded-[2.5rem] shadow-2xl border-[6px] border-slate-900 overflow-hidden">
            <div className="bg-slate-900 text-white px-6 py-2.5 flex items-center justify-between text-[11px]">
              <span>9:41 AM</span>
              <div className="w-16 h-4 rounded-full bg-slate-800" />
              <span>5G</span>
            </div>

            <div className="p-6 text-center">
              <div className="text-xs font-semibold uppercase tracking-wider text-red-600 mb-1">
                Emergency Dialer
              </div>
              <p className="text-xs text-slate-500 mb-4">Dial <strong>108</strong> for simulated dispatch</p>

              <div className="h-16 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center text-3xl font-bold tracking-[0.2em] text-slate-900 mb-2">
                {dialed || <span className="text-slate-300 tracking-normal text-lg">Enter 108</span>}
              </div>

              {dialError && <p className="text-xs text-red-600 mb-2">{dialError}</p>}

              <div className="grid grid-cols-3 gap-3 my-5">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'].map((key) => (
                  <button
                    key={key}
                    onClick={() => handleDialDigit(key)}
                    className="h-14 rounded-2xl bg-slate-100 hover:bg-slate-200 active:scale-95 text-xl font-semibold text-slate-800 transition cursor-pointer"
                  >
                    {key}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-center gap-4">
                <button
                  onClick={() => setDialed('108')}
                  className="text-xs font-semibold px-3 py-2 rounded-xl bg-blue-50 text-blue-700 hover:bg-blue-100 cursor-pointer"
                >
                  Fill 108
                </button>
                <button
                  onClick={handleCall}
                  className="w-16 h-16 rounded-full bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white shadow-lg shadow-emerald-600/30 flex items-center justify-center transition cursor-pointer"
                  aria-label="Call 108"
                >
                  <Phone className="w-7 h-7" />
                </button>
                <button
                  onClick={() => setDialed((p) => p.slice(0, -1))}
                  className="p-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                  aria-label="Delete digit"
                >
                  <Delete className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: Calling Animation */}
        {step === 'calling' && (
          <div className="max-w-sm mx-auto bg-gradient-to-b from-slate-900 to-blue-950 text-white rounded-[2.5rem] shadow-2xl border-[6px] border-slate-800 p-10 text-center">
            <div className="relative w-24 h-24 mx-auto mb-6 flex items-center justify-center">
              <div className="absolute inset-0 rounded-full bg-red-500/40 emergency-pulse-ring" />
              <div className="relative w-20 h-20 rounded-full bg-red-600 flex items-center justify-center shadow-xl">
                <Phone className="w-9 h-9 text-white" />
              </div>
            </div>
            <div className="text-3xl font-extrabold tracking-widest mb-2">108</div>
            <p className="text-sm text-blue-200">Connecting to SATSS Emergency Simulation...</p>
            <p className="text-xs text-slate-400 mt-3">Preparing voice-guided questionnaire</p>
          </div>
        )}

        {/* STEP 3: Voice-Based 3-Question Questionnaire */}
        {step === 'questions' && (
          <div className="max-w-xl mx-auto bg-white rounded-3xl shadow-lg border border-slate-200 p-6 sm:p-8">
            <div className="flex items-center justify-between mb-4">
              <span className="text-xs font-bold uppercase tracking-wider text-red-600 bg-red-50 px-3 py-1 rounded-full">
                Question {qIndex + 1} of {QUESTIONS.length}
              </span>
              <button
                onClick={() => speakQuestion(qIndex)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:text-blue-700 cursor-pointer"
              >
                <Volume2 className="w-4 h-4" /> Replay Question
              </button>
            </div>

            {/* Progress bar */}
            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden mb-6">
              <div
                className="h-full bg-red-600 transition-all duration-300"
                style={{ width: `${((qIndex + 1) / QUESTIONS.length) * 100}%` }}
              />
            </div>

            <h2 className="text-2xl font-extrabold text-slate-900 mb-2">{currentQuestion.title}</h2>
            <p className="text-sm text-slate-600 mb-6">{currentQuestion.prompt}</p>

            <div className="flex flex-col items-center mb-5">
              <button
                onClick={handleRecordVoice}
                className={`w-20 h-20 rounded-full flex items-center justify-center shadow-lg transition cursor-pointer ${
                  isListening
                    ? 'bg-red-600 text-white animate-pulse'
                    : 'bg-blue-600 hover:bg-blue-700 text-white'
                }`}
                aria-label="Record voice answer"
              >
                <Mic className="w-8 h-8" />
              </button>
              <span className="text-xs text-slate-500 mt-2">
                {isListening ? 'Recording... speak now' : 'Tap microphone to speak'}
              </span>
              {speechNotice && <p className="text-xs text-blue-600 mt-1 text-center">{speechNotice}</p>}
            </div>

            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Review or Edit Your Response
            </label>
            <textarea
              rows={3}
              value={answers[currentAnswerKey]}
              onChange={(e) =>
                setAnswers((prev) => ({ ...prev, [currentAnswerKey]: e.target.value }))
              }
              placeholder={currentQuestion.placeholder}
              className="w-full rounded-2xl border border-slate-300 px-4 py-3 text-sm focus:border-blue-500 outline-none mb-6"
            />

            <div className="flex items-center justify-between gap-3">
              <button
                onClick={() => (qIndex === 0 ? setStep('dialer') : setQIndex(qIndex - 1))}
                className="px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Back
              </button>
              <button
                onClick={() => {
                  setSpeechNotice('');
                  if (qIndex < QUESTIONS.length - 1) setQIndex(qIndex + 1);
                  else setStep('location');
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
              >
                {qIndex < QUESTIONS.length - 1 ? 'Next Question' : 'Confirm Location'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: Location Confirmation */}
        {step === 'location' && (
          <div className="max-w-3xl mx-auto bg-white rounded-3xl shadow-lg border border-slate-200 p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-xl font-bold text-slate-900">Confirm Emergency Location</h2>
                <p className="text-xs text-slate-500">{geoStatus}</p>
              </div>
              <button
                onClick={handleDetectLocation}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Navigation className="w-4 h-4" /> Detect My GPS
              </button>
            </div>

            <SATSSMap
              center={[coords.lat, coords.lng]}
              zoom={13}
              height="340px"
              hospitals={state.hospitals}
              cases={[
                {
                  id: 'DRAFT',
                  userLocation: answers.location || 'Selected Emergency Point',
                  lat: coords.lat,
                  lng: coords.lng,
                  victims: 1,
                  description: answers.incident,
                  status: 'NEW',
                  assignedAmbulanceId: null,
                  targetHospitalId: null,
                  selectedRouteId: null,
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString(),
                },
              ]}
              onPickLocation={(lat, lng) => {
                setCoords({ lat, lng });
                setGeoStatus('Manual location updated from map click.');
              }}
            />

            <div className="grid sm:grid-cols-2 gap-3 mt-4 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
              <div>
                <span className="text-slate-500">Latitude:</span>{' '}
                <strong className="font-mono">{coords.lat.toFixed(5)}</strong>
              </div>
              <div>
                <span className="text-slate-500">Longitude:</span>{' '}
                <strong className="font-mono">{coords.lng.toFixed(5)}</strong>
              </div>
            </div>

            <div className="flex items-center justify-between mt-6">
              <button
                onClick={() => setStep('questions')}
                className="px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Back
              </button>
              <button
                onClick={() => setStep('summary')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
              >
                Review Summary <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 5: Summary & Confirm Emergency */}
        {step === 'summary' && (
          <div className="max-w-xl mx-auto bg-white rounded-3xl shadow-lg border border-slate-200 p-6 sm:p-8">
            <h2 className="text-2xl font-bold text-slate-900 mb-1">Emergency Case Summary</h2>
            <p className="text-xs text-slate-500 mb-6">
              Review all details carefully before confirming dispatch.
            </p>

            <div className="space-y-3 bg-slate-50 rounded-2xl p-4 border border-slate-200 text-sm mb-6">
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Location</span>
                <span className="font-semibold text-right">
                  {answers.location || 'Kamareddy Central Zone'}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Coordinates</span>
                <span className="font-mono text-xs">
                  {coords.lat.toFixed(4)}, {coords.lng.toFixed(4)}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Victims</span>
                <span className="font-semibold">{answers.victims || '1'}</span>
              </div>
              <div className="pt-2 border-t border-slate-200">
                <span className="text-slate-500 block text-xs mb-1">Incident Description</span>
                <p className="font-medium text-slate-800">
                  {answers.incident || 'Emergency reported via 108 simulation.'}
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                onClick={() => setStep('location')}
                className="px-4 py-3 rounded-xl border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Edit Location
              </button>
              <button
                onClick={handleConfirmEmergency}
                className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold shadow-lg shadow-red-600/25 cursor-pointer"
              >
                <CheckCircle2 className="w-5 h-5" />
                CONFIRM EMERGENCY
              </button>
            </div>
          </div>
        )}

        {/* STEP 6: Active Emergency Map, Hospitals & Live Chat */}
        {step === 'active' && activeCase && (
          <div className="space-y-6">
            {/* Case Status Banner */}
            <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-red-100 text-red-700">
                    {activeCase.id}
                  </span>
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-700">
                    {activeCase.status}
                  </span>
                </div>
                <h2 className="text-lg font-bold text-slate-900">{activeCase.userLocation}</h2>
                <p className="text-xs text-slate-500">
                  {activeCase.victims} victim(s) · {activeCase.description}
                </p>
              </div>

              {assignedAmbulance ? (
                <div className="bg-blue-50 border border-blue-200 rounded-2xl px-4 py-2.5 text-xs">
                  <div className="font-bold text-blue-900 flex items-center gap-1.5">
                    <AmbulanceIcon className="w-4 h-4 text-blue-600" />
                    {assignedAmbulance.id} · {assignedAmbulance.driverName}
                  </div>
                  <div className="text-blue-700 flex items-center gap-3 mt-1">
                    <span className="inline-flex items-center gap-1">
                      <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                      {assignedAmbulance.rating}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      ETA: {activeCase.etaMinutes ?? 'Calculating'} min
                    </span>
                  </div>
                </div>
              ) : (
                <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 px-3 py-2 rounded-xl font-medium">
                  Waiting for a driver in /driver portal to accept...
                </div>
              )}
            </div>

            <div className="grid lg:grid-cols-3 gap-6">
              {/* Interactive Map */}
              <div className="lg:col-span-2 bg-white rounded-3xl p-4 border border-slate-200 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <h3 className="font-bold text-sm">Live Emergency &amp; Government Hospitals Map</h3>
                  <div className="flex flex-wrap gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1"><i className="w-2.5 h-2.5 rounded-full bg-red-600" /> Emergency</span>
                    <span className="inline-flex items-center gap-1"><i className="w-2.5 h-2.5 rounded-full bg-blue-600" /> Available</span>
                    <span className="inline-flex items-center gap-1"><i className="w-2.5 h-2.5 rounded-full bg-orange-500" /> Busy</span>
                    <span className="inline-flex items-center gap-1"><i className="w-2.5 h-2.5 rounded bg-emerald-600" /> Govt. Hospital</span>
                  </div>
                </div>
                <SATSSMap
                  center={[activeCase.lat, activeCase.lng]}
                  zoom={13}
                  height="380px"
                  hospitals={state.hospitals}
                  ambulances={state.ambulances.filter((a) => a.status !== 'offline')}
                  cases={[activeCase]}
                  vehicles={state.vehicles.filter((v) => v.caseId === activeCase.id)}
                />
              </div>

              {/* Driver Chat */}
              <div className="lg:col-span-1">
                <CaseChatPanel
                  caseId={activeCase.id}
                  role="user"
                  senderName="Emergency Caller"
                  title="Driver Communication"
                  quickMessages={[
                    'Please hurry!',
                    'I am near the main gate.',
                    'Patient is conscious.',
                  ]}
                />
              </div>
            </div>

            {/* Nearby Lists */}
            <div className="grid md:grid-cols-2 gap-6">
              <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-sm">
                <h3 className="font-bold text-sm mb-3 flex items-center gap-2 text-emerald-700">
                  <Building2 className="w-4 h-4" /> Nearby Government Hospitals Only
                </h3>
                <div className="space-y-2.5">
                  {sortedHospitals.map((h) => (
                    <div
                      key={h.id}
                      className="flex items-start justify-between gap-3 p-3 rounded-xl bg-emerald-50/60 border border-emerald-100"
                    >
                      <div>
                        <div className="font-semibold text-xs text-slate-900">{h.name}</div>
                        <div className="text-[11px] text-emerald-700 font-medium">{h.type}</div>
                        <div className="text-[11px] text-slate-500">{h.address}</div>
                      </div>
                      <span className="text-xs font-bold text-emerald-700 shrink-0">
                        {h.distance} km
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-sm">
                <h3 className="font-bold text-sm mb-3 flex items-center gap-2 text-blue-700">
                  <AmbulanceIcon className="w-4 h-4" /> Nearby Ambulances
                </h3>
                <div className="space-y-2.5">
                  {sortedAmbulances.map((a) => (
                    <div
                      key={a.id}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200"
                    >
                      <div>
                        <div className="font-semibold text-xs text-slate-900">
                          {a.id} — {a.driverName}
                        </div>
                        <div className="text-[11px] text-slate-500">{a.vehicleNumber}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-xs font-bold text-slate-800">{a.distance} km</div>
                        <span
                          className={`text-[10px] font-semibold uppercase ${
                            a.status === 'available' ? 'text-blue-600' : 'text-orange-600'
                          }`}
                        >
                          {a.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      <UserChatbot activeCase={activeCase} />
    </div>
  );
};
