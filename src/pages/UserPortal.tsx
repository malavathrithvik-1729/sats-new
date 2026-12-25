import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Phone,
  Delete,
  Mic,
  Volume2,
  CheckCircle2,
  ArrowLeft,
  ArrowRight,
  Navigation,
  MessageSquare,
  Bot,
  X,
} from 'lucide-react';
import { useSATSS, getAmbulanceById } from '../context/SATSSContext';
import { DEFAULT_CENTER } from '../data/mockData';
import { SATSSMap } from '../components/SATSSMap';
import { CaseChatPanel } from '../components/CaseChatPanel';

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

const FIRST_AID_TOPICS: Record<string, string> = {
  bleeding:
    'Severe Bleeding:\n1. Press a clean cloth FIRMLY over the wound — do not lift.\n2. Add more cloth on top if soaked.\n3. Keep the person lying down and warm.',
  unconscious:
    'Unconscious Person:\n1. Check breathing for 5 seconds.\n2. If breathing: roll into recovery position.\n3. If NOT breathing: start CPR (30 compressions + 2 breaths).\n4. NEVER give water or food.',
  fracture:
    'Broken Bone:\n1. Do NOT move or straighten the limb.\n2. Support with rolled clothing or jacket.\n3. If skin is broken, cover with clean cloth.',
  crash:
    'Vehicle Crash:\n1. Warn oncoming vehicles.\n2. Switch off ignition if safe.\n3. Do NOT move victims unless there is fire or smoke.',
};

export const UserPortal: React.FC = () => {
  const { state, createEmergencyCase, sendMessage } = useSATSS();

  const [step, setStep] = useState<Step>('dialer');
  const [dialed, setDialed] = useState('');
  const [dialError, setDialError] = useState('');

  const [qIndex, setQIndex] = useState(0);
  const [answers, setAnswers] = useState({ location: '', victims: '1', incident: '' });
  const [isListening, setIsListening] = useState(false);
  const [speechNotice, setSpeechNotice] = useState('');

  const [coords, setCoords] = useState<{ lat: number; lng: number }>({
    lat: DEFAULT_CENTER[0] + 0.004,
    lng: DEFAULT_CENTER[1] - 0.004,
  });
  const [geoStatus, setGeoStatus] = useState('Tap "Use My Location" or click the map.');
  const [activeCaseId, setActiveCaseId] = useState<string | null>(null);

  const [landmarkInput, setLandmarkInput] = useState('');
  const [landmarkSent, setLandmarkSent] = useState(false);
  const [showCallModal, setShowCallModal] = useState(false);
  const [callText, setCallText] = useState('Dialing…');
  const [dismissedArrival, setDismissedArrival] = useState(false);

  // Floating drawer buttons on active view: Chatbot + Driver Chat right below it
  const [activePanel, setActivePanel] = useState<'none' | 'bot' | 'driver'>('none');

  // Inline First-Aid AI Assistant messages (matches old victim.html)
  const [aiMessages, setAiMessages] = useState<Array<{ who: 'bot' | 'user'; text: string }>>([
    {
      who: 'bot',
      text: 'Hello! I am the Lifeline First-Aid Assistant. Ambulance is dispatched. Ask me anything about first aid.',
    },
  ]);
  const [aiInput, setAiInput] = useState('');

  const activeCase = activeCaseId
    ? state.cases.find((c) => c.id === activeCaseId) ?? null
    : null;
  const assignedAmbulance = activeCase
    ? getAmbulanceById(state.ambulances, activeCase.assignedAmbulanceId)
    : undefined;

  const speak = (text: string) => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 0.96;
      window.speechSynthesis.speak(u);
    }
  };

  useEffect(() => {
    if (step === 'questions') {
      const q = QUESTIONS[qIndex];
      speak(`${q.title}. ${q.prompt}`);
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
    setTimeout(() => setStep('questions'), 1800);
  };

  const handleRecordVoice = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: any; webkitSpeechRecognition?: any })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: any }).webkitSpeechRecognition;

    if (!SpeechRec) {
      setSpeechNotice('Speech recognition unavailable. Please type below.');
      return;
    }

    setSpeechNotice('Listening... speak clearly.');
    setIsListening(true);
    const recognition = new SpeechRec();
    recognition.lang = 'en-IN';
    recognition.interimResults = false;
    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      const key = QUESTIONS[qIndex].id;
      setAnswers((prev) => ({ ...prev, [key]: transcript }));
      setSpeechNotice('Transcribed! Review or edit before continuing.');
      setIsListening(false);
    };
    recognition.onerror = () => {
      setSpeechNotice('Could not capture audio. Retry or type below.');
      setIsListening(false);
    };
    recognition.onend = () => setIsListening(false);
    recognition.start();
  };

  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      setGeoStatus('Geolocation unavailable. Using Kamareddy demo coordinates.');
      return;
    }
    setGeoStatus('Requesting location permission...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGeoStatus(`Captured: ${pos.coords.latitude.toFixed(5)}°N, ${pos.coords.longitude.toFixed(5)}°E`);
      },
      () => {
        setGeoStatus('Permission denied — using Kamareddy default coordinates (or click map).');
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
    setDismissedArrival(false);
    setStep('active');
  };

  const handleAskAI = (topicOrText: string) => {
    const q = topicOrText.trim();
    if (!q) return;
    const lower = q.toLowerCase();
    let reply =
      'Stay calm. Keep the victim safe and do not give water if unconscious. The assigned ambulance is prioritized via green corridor signals.';
    if (lower.includes('bleed') || lower.includes('blood')) reply = FIRST_AID_TOPICS.bleeding;
    else if (lower.includes('unconscious') || lower.includes('cpr'))
      reply = FIRST_AID_TOPICS.unconscious;
    else if (lower.includes('fracture') || lower.includes('bone'))
      reply = FIRST_AID_TOPICS.fracture;
    else if (lower.includes('crash') || lower.includes('fire')) reply = FIRST_AID_TOPICS.crash;
    else if (lower.includes('status') && activeCase) {
      reply = `Case ${activeCase.id} status: ${activeCase.status}.${
        assignedAmbulance ? ` Ambulance ${assignedAmbulance.id} (${assignedAmbulance.driverName}).` : ''
      }`;
    }

    setAiMessages((prev) => [...prev, { who: 'user', text: q }, { who: 'bot', text: reply }]);
    setAiInput('');
  };

  const handleSendLandmark = () => {
    if (!landmarkInput.trim() || !activeCase) return;
    sendMessage(activeCase.id, 'user', 'Emergency Caller', `📍 Landmark: ${landmarkInput.trim()}`);
    setLandmarkInput('');
    setLandmarkSent(true);
    setTimeout(() => setLandmarkSent(false), 3000);
  };

  const handleOpenCall = () => {
    setShowCallModal(true);
    setCallText('Connecting…');
    speak('Calling ambulance driver.');
    setTimeout(() => {
      setCallText(
        `Driver: "Hello, ${assignedAmbulance?.driverName ?? 'Emergency Team'} here. Smart signal corridor is active — stay calm."`
      );
      speak('We have signal clearance on the route. Stay calm.');
    }, 1500);
  };

  const showArrivalOverlay =
    activeCase?.status === 'Reached emergency location' && !dismissedArrival;

  const currentQuestion = QUESTIONS[qIndex];
  const currentAnswerKey = currentQuestion.id;

  return (
    <div className="h-screen flex flex-col bg-[#0b1120] text-[#f1f5f9] overflow-hidden">
      {/* Top Bar — matches old victim.html (52px, #080f1e) */}
      <header className="h-[52px] shrink-0 bg-[#080f1e] border-b border-[#243556] flex items-center justify-between px-4 z-30">
        <div className="flex items-center gap-2.5 font-extrabold text-[15px]">
          <Link to="/" className="text-slate-400 hover:text-white transition" title="Home">
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <span>🚨</span>
          <span>Team Lifeline — Emergency Help</span>
        </div>

        <div className="hidden sm:flex items-center">
          <span
            className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-extrabold border ${
              activeCase?.assignedAmbulanceId
                ? 'bg-[#10b981]/15 border-[#10b981] text-[#6ee7b7]'
                : 'bg-[#ef4444]/15 border-[#ef4444] text-[#fca5a5]'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full animate-subtle-ping ${
                activeCase?.assignedAmbulanceId ? 'bg-[#10b981]' : 'bg-[#ef4444]'
              }`}
            />
            {activeCase ? activeCase.status : 'Ready — Dial 108'}
          </span>
        </div>

        <div className="flex items-center gap-2 text-[11px]">
          <Link
            to="/driver"
            className="px-2.5 py-1 rounded border border-[#243556] hover:bg-[#182644] text-slate-200 font-semibold"
          >
            🚑 Driver
          </Link>
          <Link
            to="/admin"
            className="px-2.5 py-1 rounded border border-[#243556] hover:bg-[#182644] text-slate-200 font-semibold"
          >
            Admin
          </Link>
        </div>
      </header>

      {/* ACTIVE VIEW — EXACT old victim.html split layout */}
      {step === 'active' && activeCase ? (
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-[360px_1fr] overflow-hidden relative">
          {/* Left Sidebar */}
          <aside className="bg-[#111d35] border-r border-[#243556] overflow-y-auto p-3.5 flex flex-col gap-3">
            {/* 1. Ambulance Status Card */}
            <div className="bg-[#182644] border border-[#10b981]/40 rounded-[10px] p-3">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#34d399] mb-2">
                🚑 Ambulance Status
              </div>

              {!assignedAmbulance ? (
                <div className="bg-[#0ea5e9]/10 border border-[#0ea5e9]/35 rounded-lg p-3 text-center text-[#7dd3fc] text-xs leading-relaxed">
                  <div className="text-xl mb-1">📡</div>
                  <b>Ambulance has been requested.</b>
                  <br />
                  Waiting for driver to accept…
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div className="bg-black/30 p-2 rounded">
                      <div className="text-[#94a3b8] text-[10px]">Vehicle</div>
                      <b className="text-white">{assignedAmbulance.id}</b>
                    </div>
                    <div className="bg-black/30 p-2 rounded">
                      <div className="text-[#94a3b8] text-[10px]">Driver</div>
                      <b className="text-white">{assignedAmbulance.driverName}</b>
                    </div>
                  </div>
                  <div className="flex justify-between items-center bg-black/40 px-3 py-2 rounded-lg">
                    <div>
                      <div className="text-[10px] text-[#94a3b8]">ETA</div>
                      <div className="text-2xl font-black text-[#10b981] font-mono">
                        {activeCase.etaMinutes ? `${activeCase.etaMinutes} min` : '—'}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] text-[#94a3b8]">Distance Away</div>
                      <div className="text-xl font-extrabold font-mono text-white">
                        {activeCase.remainingDistanceKm !== undefined
                          ? `${activeCase.remainingDistanceKm} km`
                          : '—'}
                      </div>
                    </div>
                  </div>
                  <div className="bg-[#10b981]/10 border border-[#10b981]/30 px-2.5 py-1.5 rounded text-[11px] text-[#6ee7b7]">
                    🟢 Smart corridor active — signals turning green
                  </div>
                </div>
              )}

              <button
                onClick={handleOpenCall}
                className="w-full mt-2.5 py-2 rounded-lg bg-[#ef4444] hover:bg-red-600 text-white text-xs font-bold cursor-pointer"
              >
                📞 Talk with Ambulance Team
              </button>
            </div>

            {/* 2. Your Location */}
            <div className="bg-[#182644] border border-[#243556] rounded-[10px] p-3">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#94a3b8] mb-1.5">
                📍 Your Location
              </div>
              <div className="text-xs text-[#cbd5e1] mb-2 font-mono">
                {activeCase.lat.toFixed(5)}°N, {activeCase.lng.toFixed(5)}°E
              </div>
              <div className="flex gap-1.5">
                <input
                  value={landmarkInput}
                  onChange={(e) => setLandmarkInput(e.target.value)}
                  placeholder="Add landmark e.g. near blue ATM…"
                  className="flex-1 bg-[#0c1424] border border-[#243556] rounded-md px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#0ea5e9]"
                />
                <button
                  onClick={handleSendLandmark}
                  className="px-3 py-1.5 rounded-md bg-[#10b981] hover:bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                >
                  Send
                </button>
              </div>
              {landmarkSent && (
                <div className="text-[11px] text-[#10b981] mt-1">✓ Sent to driver</div>
              )}
            </div>

            {/* 3. First-Aid AI Assistant */}
            <div className="bg-[#182644] border border-[#243556] rounded-[10px] overflow-hidden flex flex-col flex-1 min-h-[220px]">
              <div className="px-3 py-2 bg-[#0f172a] border-b border-[#243556] flex justify-between items-center">
                <span className="text-[11px] font-extrabold text-[#38bdf8]">
                  🤖 FIRST-AID AI ASSISTANT
                </span>
                <span className="text-[10px] text-[#10b981] font-bold">Online</span>
              </div>
              <div className="flex-1 overflow-y-auto p-2.5 space-y-2 bg-[#090e18]">
                {aiMessages.map((m, i) => (
                  <div
                    key={i}
                    className={`flex ${m.who === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[90%] px-3 py-2 rounded-xl text-[11.5px] whitespace-pre-line ${
                        m.who === 'user'
                          ? 'bg-[#059669] text-white rounded-br-sm'
                          : 'bg-[#1e3a8a] text-[#eff6ff] rounded-bl-sm'
                      }`}
                    >
                      {m.text}
                    </div>
                  </div>
                ))}
              </div>
              <div className="px-2 py-1.5 bg-[#0f172a] border-t border-[#243556] flex flex-wrap gap-1">
                {['Bleeding', 'Unconscious', 'Fracture', 'Crash'].map((t) => (
                  <button
                    key={t}
                    onClick={() => handleAskAI(t)}
                    className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 hover:bg-blue-600 text-slate-200 cursor-pointer"
                  >
                    {t}
                  </button>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAskAI(aiInput);
                }}
                className="p-2 bg-[#0c1424] border-t border-[#243556] flex gap-1.5"
              >
                <input
                  value={aiInput}
                  onChange={(e) => setAiInput(e.target.value)}
                  placeholder="Ask first-aid question…"
                  className="flex-1 bg-[#0b1120] border border-[#243556] rounded px-2.5 py-1.5 text-xs text-white outline-none"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded bg-[#10b981] text-white text-xs font-bold cursor-pointer"
                >
                  Ask
                </button>
              </form>
            </div>
          </aside>

          {/* Right Map Area: ONLY User location + Assigned ambulance */}
          <div className="relative h-full w-full">
            {/* Floating HUD Pill */}
            <div className="absolute top-3 left-3 right-3 z-[600] pointer-events-none">
              <div className="bg-[#0f172a]/92 backdrop-blur-md border border-white/15 rounded-[10px] px-4 py-2 flex items-center gap-5 shadow-2xl max-w-xl">
                <div>
                  <div className="text-[9px] uppercase font-bold text-[#94a3b8]">ETA</div>
                  <div className="text-lg font-black font-mono text-[#10b981]">
                    {activeCase.etaMinutes ? `${activeCase.etaMinutes} min` : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[9px] uppercase font-bold text-[#94a3b8]">Distance</div>
                  <div className="text-lg font-black font-mono text-white">
                    {activeCase.remainingDistanceKm !== undefined
                      ? `${activeCase.remainingDistanceKm} km`
                      : '—'}
                  </div>
                </div>
                <div className="text-xs text-[#38bdf8] font-medium truncate">
                  {assignedAmbulance
                    ? `🟢 ${assignedAmbulance.id} (${assignedAmbulance.driverName}) — ${activeCase.status}`
                    : 'Ambulance dispatched — waiting to start'}
                </div>
              </div>
            </div>

            <SATSSMap
              center={[activeCase.lat, activeCase.lng]}
              zoom={14}
              height="100%"
              cases={[activeCase]}
              ambulances={assignedAmbulance ? [assignedAmbulance] : []}
              fitBoundsPoints={
                assignedAmbulance
                  ? [
                      [activeCase.lat, activeCase.lng],
                      [assignedAmbulance.lat, assignedAmbulance.lng],
                    ]
                  : undefined
              }
            />

            {/* Floating Chatbot button + Driver Chat button right below it */}
            <div className="absolute bottom-14 right-4 z-[700] flex flex-col gap-2">
              <button
                onClick={() => setActivePanel(activePanel === 'bot' ? 'none' : 'bot')}
                className="w-12 h-12 rounded-full bg-[#1e3a8a] hover:bg-blue-700 text-white shadow-xl border border-blue-400/40 flex items-center justify-center cursor-pointer"
                title="First-Aid Chatbot"
              >
                <Bot className="w-5 h-5" />
              </button>
              <button
                onClick={() => setActivePanel(activePanel === 'driver' ? 'none' : 'driver')}
                className="w-12 h-12 rounded-full bg-[#10b981] hover:bg-emerald-600 text-white shadow-xl border border-emerald-300/40 flex items-center justify-center cursor-pointer"
                title="Chat with Driver"
              >
                <MessageSquare className="w-5 h-5" />
              </button>
            </div>

            {/* Popover for Driver Chat or Bot */}
            {activePanel !== 'none' && (
              <div className="absolute bottom-14 right-20 z-[700] w-80 max-w-[85vw] shadow-2xl">
                <div className="relative">
                  <button
                    onClick={() => setActivePanel('none')}
                    className="absolute -top-2 -right-2 z-10 w-6 h-6 rounded-full bg-slate-800 text-white border border-slate-600 flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                  {activePanel === 'driver' ? (
                    <CaseChatPanel
                      caseId={activeCase.id}
                      role="user"
                      senderName="Emergency Caller"
                      title="Driver Chat"
                      dark
                      quickMessages={['Please hurry!', 'Near main gate.', 'Patient conscious.']}
                    />
                  ) : (
                    <div className="bg-[#0f172a] border border-[#243556] rounded-2xl p-3 text-xs space-y-2">
                      <div className="font-bold text-[#38bdf8]">First-Aid Quick Help</div>
                      <div className="flex flex-wrap gap-1.5">
                        {Object.keys(FIRST_AID_TOPICS).map((k) => (
                          <button
                            key={k}
                            onClick={() => handleAskAI(k)}
                            className="px-2.5 py-1 rounded-full bg-blue-900/60 hover:bg-blue-700 text-blue-100 capitalize cursor-pointer"
                          >
                            {k}
                          </button>
                        ))}
                      </div>
                      <div className="text-slate-300 bg-black/30 p-2 rounded max-h-40 overflow-y-auto whitespace-pre-line">
                        {aiMessages[aiMessages.length - 1]?.text}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* PRE-ACTIVE ENTRY FLOW (Dialer → Questionnaire → Location → Summary) */
        <main className="flex-1 overflow-y-auto flex items-center justify-center p-4 bg-[radial-gradient(ellipse_at_50%_0%,#1a2e50_0%,#070c18_70%)]">
          {step === 'dialer' && (
            <div className="w-full max-w-sm bg-[#101c33] border border-[#243556] rounded-2xl p-6 shadow-2xl text-center">
              <div className="text-xs font-bold uppercase tracking-wider text-[#ef4444] mb-1">
                Emergency Dialer (Simulation)
              </div>
              <p className="text-xs text-[#94a3b8] mb-4">Dial <b>108</b> to start reporting</p>

              <div className="h-14 rounded-xl bg-[#0c1424] border border-[#243556] flex items-center justify-center text-3xl font-black tracking-[0.2em] text-white mb-2">
                {dialed || <span className="text-slate-600 text-base tracking-normal">Enter 108</span>}
              </div>
              {dialError && <p className="text-xs text-[#ef4444] mb-2">{dialError}</p>}

              <div className="grid grid-cols-3 gap-2.5 my-4">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'].map((k) => (
                  <button
                    key={k}
                    onClick={() => handleDialDigit(k)}
                    className="h-12 rounded-xl bg-[#182644] hover:bg-[#243556] text-lg font-bold text-white transition cursor-pointer"
                  >
                    {k}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-center gap-4">
                <button
                  onClick={() => setDialed('108')}
                  className="text-xs font-bold px-3 py-2 rounded-lg bg-[#0ea5e9]/20 text-[#38bdf8] border border-[#0ea5e9]/40 cursor-pointer"
                >
                  Fill 108
                </button>
                <button
                  onClick={handleCall}
                  className="w-14 h-14 rounded-full bg-[#10b981] hover:bg-emerald-600 text-white flex items-center justify-center shadow-lg cursor-pointer"
                >
                  <Phone className="w-6 h-6" />
                </button>
                <button
                  onClick={() => setDialed((p) => p.slice(0, -1))}
                  className="p-3 rounded-lg bg-[#182644] hover:bg-[#243556] text-slate-300 cursor-pointer"
                >
                  <Delete className="w-5 h-5" />
                </button>
              </div>
            </div>
          )}

          {step === 'calling' && (
            <div className="w-full max-w-sm bg-[#101c33] border border-[#243556] rounded-2xl p-10 text-center shadow-2xl">
              <div className="relative w-24 h-24 mx-auto mb-5 flex items-center justify-center">
                <div className="absolute inset-0 rounded-full bg-[#ef4444]/40 emergency-pulse-ring" />
                <div className="relative w-20 h-20 rounded-full bg-[#ef4444] flex items-center justify-center">
                  <Phone className="w-9 h-9 text-white" />
                </div>
              </div>
              <div className="text-3xl font-black tracking-widest mb-1">108</div>
              <p className="text-xs text-[#38bdf8]">Connecting to Team Lifeline Emergency System…</p>
            </div>
          )}

          {step === 'questions' && (
            <div className="w-full max-w-lg bg-[#101c33] border border-[#243556] rounded-2xl p-6 shadow-2xl">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] font-bold uppercase text-[#ef4444] bg-[#ef4444]/15 border border-[#ef4444]/30 px-2.5 py-0.5 rounded-full">
                  Question {qIndex + 1} of {QUESTIONS.length}
                </span>
                <button
                  onClick={() => speak(`${currentQuestion.title}. ${currentQuestion.prompt}`)}
                  className="inline-flex items-center gap-1 text-xs text-[#38bdf8] cursor-pointer"
                >
                  <Volume2 className="w-4 h-4" /> Replay
                </button>
              </div>

              <h2 className="text-xl font-black mb-1">{currentQuestion.title}</h2>
              <p className="text-xs text-[#94a3b8] mb-5">{currentQuestion.prompt}</p>

              <div className="flex flex-col items-center mb-4">
                <button
                  onClick={handleRecordVoice}
                  className={`w-16 h-16 rounded-full flex items-center justify-center shadow-lg cursor-pointer ${
                    isListening ? 'bg-[#7f1d1d] animate-pulse' : 'bg-[#ef4444] hover:bg-red-600'
                  }`}
                >
                  <Mic className="w-7 h-7 text-white" />
                </button>
                <span className="text-[11px] text-[#94a3b8] mt-1.5">
                  {isListening ? 'Recording…' : 'Tap microphone to speak'}
                </span>
                {speechNotice && <p className="text-[11px] text-[#38bdf8] mt-1">{speechNotice}</p>}
              </div>

              <textarea
                rows={3}
                value={answers[currentAnswerKey]}
                onChange={(e) =>
                  setAnswers((prev) => ({ ...prev, [currentAnswerKey]: e.target.value }))
                }
                placeholder={currentQuestion.placeholder}
                className="w-full bg-[#0c1424] border border-[#243556] rounded-lg p-3 text-sm text-white outline-none focus:border-[#0ea5e9] mb-4"
              />

              <div className="flex justify-between">
                <button
                  onClick={() => (qIndex === 0 ? setStep('dialer') : setQIndex(qIndex - 1))}
                  className="px-4 py-2 rounded-lg border border-[#243556] text-xs font-semibold text-slate-300 cursor-pointer"
                >
                  Back
                </button>
                <button
                  onClick={() => {
                    setSpeechNotice('');
                    if (qIndex < QUESTIONS.length - 1) setQIndex(qIndex + 1);
                    else setStep('location');
                  }}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#10b981] hover:bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                >
                  {qIndex < QUESTIONS.length - 1 ? 'Next' : 'Confirm Location'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {step === 'location' && (
            <div className="w-full max-w-2xl bg-[#101c33] border border-[#243556] rounded-2xl p-5 shadow-2xl">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h2 className="text-lg font-bold">Confirm Your Location (Kamareddy)</h2>
                  <p className="text-[11px] text-[#94a3b8]">{geoStatus}</p>
                </div>
                <button
                  onClick={handleDetectLocation}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0ea5e9] text-white text-xs font-bold cursor-pointer"
                >
                  <Navigation className="w-3.5 h-3.5" /> Use My Location
                </button>
              </div>
              <div className="h-[300px] rounded-xl overflow-hidden border border-[#243556]">
                <SATSSMap
                  center={[coords.lat, coords.lng]}
                  zoom={14}
                  height="300px"
                  cases={[
                    {
                      id: 'DRAFT',
                      userLocation: answers.location || 'Emergency Point',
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
                    setGeoStatus('Location updated from map click.');
                  }}
                />
              </div>
              <div className="flex justify-between mt-4">
                <button
                  onClick={() => setStep('questions')}
                  className="px-4 py-2 rounded-lg border border-[#243556] text-xs font-semibold text-slate-300 cursor-pointer"
                >
                  Back
                </button>
                <button
                  onClick={() => setStep('summary')}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#10b981] hover:bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                >
                  Review &amp; Confirm <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {step === 'summary' && (
            <div className="w-full max-w-md bg-[#101c33] border border-[#243556] rounded-2xl p-6 shadow-2xl">
              <h2 className="text-xl font-black mb-1">Confirm Emergency</h2>
              <p className="text-xs text-[#94a3b8] mb-4">
                Review details before sending to Admin &amp; Ambulance Driver portals.
              </p>
              <div className="bg-[#0c1424] border border-[#243556] rounded-xl p-4 space-y-2.5 text-xs mb-5">
                <div className="flex justify-between">
                  <span className="text-[#94a3b8]">Location</span>
                  <span className="font-semibold text-right">{answers.location || 'Kamareddy Central Zone'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#94a3b8]">GPS</span>
                  <span className="font-mono">{coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#94a3b8]">Victims</span>
                  <span className="font-bold">{answers.victims || '1'}</span>
                </div>
                <div className="pt-2 border-t border-[#243556]">
                  <span className="text-[#94a3b8] block mb-1">Incident</span>
                  <p className="text-white">{answers.incident || 'Emergency reported via 108 simulation.'}</p>
                </div>
              </div>
              <button
                onClick={handleConfirmEmergency}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-[#059669] to-[#10b981] text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg cursor-pointer"
              >
                <CheckCircle2 className="w-5 h-5" /> 🚨 CALL FOR EMERGENCY
              </button>
            </div>
          )}
        </main>
      )}

      {/* Arrival Overlay (matches old victim.html) */}
      {showArrivalOverlay && (
        <div className="fixed inset-0 z-[9000] bg-[#042f2e]/95 backdrop-blur-md flex flex-col items-center justify-center text-center p-6">
          <div className="text-6xl mb-4">🚑</div>
          <h2 className="text-3xl font-black text-[#34d399] mb-2">Ambulance Has Arrived!</h2>
          <p className="text-sm text-[#a7f3d0] max-w-sm mb-6">
            {assignedAmbulance?.driverName ?? 'The paramedic team'} is at your location now. Stay safe.
          </p>
          <button
            onClick={() => setDismissedArrival(true)}
            className="px-6 py-2.5 rounded-lg bg-[#10b981] text-white font-bold text-sm cursor-pointer"
          >
            Close
          </button>
        </div>
      )}

      {/* Simulated Call Modal */}
      {showCallModal && (
        <div className="fixed inset-0 z-[8000] bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#111827] border border-[#374151] rounded-2xl p-6 max-w-sm w-full text-center shadow-2xl">
            <div className="text-5xl mb-3">📞</div>
            <h3 className="text-base font-bold text-white mb-1">Calling Ambulance Driver…</h3>
            <p className="text-xs text-[#94a3b8] mb-4">
              {assignedAmbulance
                ? `${assignedAmbulance.driverName} — ${assignedAmbulance.id}`
                : 'SATSS Emergency Line'}
            </p>
            <div className="bg-black/35 border border-[#243556] rounded-lg p-3 text-xs text-[#38bdf8] mb-5 min-h-[48px]">
              {callText}
            </div>
            <button
              onClick={() => {
                if ('speechSynthesis' in window) window.speechSynthesis.cancel();
                setShowCallModal(false);
              }}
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
