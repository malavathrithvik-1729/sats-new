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
    setCallText('Ringing ambulance driver in real time…');
    speak('Calling ambulance driver.');
    if (activeCase) {
      sendMessage(activeCase.id, 'user', 'Emergency Caller', '__CALL_USER__');
    }
    setTimeout(() => {
      setCallText(
        `Call signal sent to ${assignedAmbulance?.driverName ?? 'Driver'}. You can also send instant voice notes in Driver Chat.`
      );
    }, 1500);
  };

  // Real-time incoming call alert from Driver
  const lastDriverCall = activeCase
    ? [...state.messages]
        .reverse()
        .find((m) => m.caseId === activeCase.id && m.text === '__CALL_DRIVER__')
    : undefined;
  const [seenDriverCallId, setSeenDriverCallId] = useState<string | null>(null);
  const incomingDriverCall =
    lastDriverCall && lastDriverCall.id !== seenDriverCallId ? lastDriverCall : null;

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

      {/* ACTIVE VIEW — Full-screen mobile-responsive map with 3 right-side floating buttons */}
      {step === 'active' && activeCase ? (
        <div className="relative flex-1 w-full overflow-hidden">
          {/* Compact Top Floating HUD Pill */}
          <div className="absolute top-3 left-3 right-3 z-[600] pointer-events-none">
            <div className="bg-[#0f172a]/92 backdrop-blur-md border border-white/15 rounded-xl px-3.5 py-2 flex items-center gap-4 shadow-2xl max-w-lg">
              <div className="shrink-0">
                <div className="text-[9px] uppercase font-bold text-[#94a3b8]">ETA</div>
                <div className="text-base sm:text-lg font-black font-mono text-[#10b981] leading-tight">
                  {activeCase.etaMinutes ? `${activeCase.etaMinutes}m` : '—'}
                </div>
              </div>
              <div className="shrink-0">
                <div className="text-[9px] uppercase font-bold text-[#94a3b8]">Dist</div>
                <div className="text-base sm:text-lg font-black font-mono text-white leading-tight">
                  {activeCase.remainingDistanceKm !== undefined
                    ? `${activeCase.remainingDistanceKm}km`
                    : '—'}
                </div>
              </div>
              <div className="min-w-0 flex-1 text-[11px] sm:text-xs text-[#38bdf8] font-medium truncate">
                {assignedAmbulance
                  ? `🟢 ${assignedAmbulance.id} · ${activeCase.status}`
                  : 'Waiting for ambulance to accept…'}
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

          {/* 3 Floating Right-Side Buttons: Chat with Driver, Chat with AI, Call Driver */}
          <div className="absolute bottom-20 right-3.5 z-[700] flex flex-col gap-2.5">
            <button
              onClick={() => setActivePanel(activePanel === 'driver' ? 'none' : 'driver')}
              className="w-12 h-12 rounded-full bg-[#10b981] hover:bg-emerald-600 text-white shadow-xl border-2 border-emerald-300/50 flex items-center justify-center transition active:scale-95 cursor-pointer"
              title="Chat with Driver"
              aria-label="Chat with Driver"
            >
              <MessageSquare className="w-5 h-5" />
            </button>
            <button
              onClick={() => setActivePanel(activePanel === 'bot' ? 'none' : 'bot')}
              className="w-12 h-12 rounded-full bg-[#1d4ed8] hover:bg-blue-600 text-white shadow-xl border-2 border-blue-300/50 flex items-center justify-center transition active:scale-95 cursor-pointer"
              title="Chat with AI"
              aria-label="Chat with AI"
            >
              <Bot className="w-5 h-5" />
            </button>
            <button
              onClick={handleOpenCall}
              className="w-12 h-12 rounded-full bg-[#ef4444] hover:bg-red-600 text-white shadow-xl border-2 border-red-300/50 flex items-center justify-center transition active:scale-95 cursor-pointer"
              title="Call Driver"
              aria-label="Call Driver"
            >
              <Phone className="w-5 h-5" />
            </button>
          </div>

          {/* Small Popover Box for Driver Chat or AI First-Aid Chat */}
          {activePanel !== 'none' && (
            <div className="absolute bottom-20 right-[4.5rem] left-3 sm:left-auto z-[700] sm:w-80 shadow-2xl">
              <div className="relative">
                <button
                  onClick={() => setActivePanel('none')}
                  className="absolute -top-2.5 -right-2.5 z-10 w-6 h-6 rounded-full bg-slate-900 text-white border border-slate-600 flex items-center justify-center cursor-pointer"
                  aria-label="Close panel"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
                {activePanel === 'driver' ? (
                  <CaseChatPanel
                    caseId={activeCase.id}
                    role="user"
                    senderName="Emergency Caller"
                    title="Chat with Driver"
                    dark
                    quickMessages={['Please hurry!', 'Near main gate.', 'Patient conscious.']}
                  />
                ) : (
                  <div className="bg-[#0f172a] border border-[#243556] rounded-2xl overflow-hidden flex flex-col max-h-80 text-xs shadow-2xl">
                    <div className="px-3 py-2 bg-[#080f1e] border-b border-[#243556] flex items-center justify-between">
                      <span className="font-extrabold text-[#38bdf8]">🤖 First-Aid AI</span>
                      <span className="text-[10px] text-[#10b981] font-bold">Online</span>
                    </div>
                    <div className="flex-1 overflow-y-auto p-2.5 space-y-2 bg-[#090e18] min-h-[140px]">
                      {aiMessages.map((m, i) => (
                        <div
                          key={i}
                          className={`flex ${m.who === 'user' ? 'justify-end' : 'justify-start'}`}
                        >
                          <div
                            className={`max-w-[90%] px-2.5 py-1.5 rounded-xl text-[11px] whitespace-pre-line ${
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
                        placeholder="Ask first-aid…"
                        className="flex-1 bg-[#0b1120] border border-[#243556] rounded px-2.5 py-1.5 text-xs text-white outline-none"
                      />
                      <button
                        type="submit"
                        className="px-3 py-1.5 rounded bg-[#1d4ed8] text-white text-xs font-bold cursor-pointer"
                      >
                        Ask
                      </button>
                    </form>
                  </div>
                )}
              </div>
            </div>
          )}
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

      {/* Real-time Incoming Call Banner from Driver */}
      {incomingDriverCall && (
        <div className="fixed inset-0 z-[8500] bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#111827] border-2 border-[#10b981] rounded-2xl p-6 max-w-sm w-full text-center shadow-2xl">
            <div className="text-5xl mb-2 animate-bounce">📞</div>
            <h3 className="text-lg font-black text-white mb-1">Incoming Call from Driver!</h3>
            <p className="text-xs text-[#6ee7b7] mb-5">{incomingDriverCall.senderName}</p>
            <div className="flex justify-center gap-4">
              <button
                onClick={() => {
                  setSeenDriverCallId(incomingDriverCall.id);
                  setActivePanel('driver');
                }}
                className="px-5 py-2.5 rounded-full bg-[#10b981] hover:bg-emerald-600 text-white text-xs font-bold cursor-pointer"
              >
                Open Chat &amp; Voice
              </button>
              <button
                onClick={() => setSeenDriverCallId(incomingDriverCall.id)}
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
