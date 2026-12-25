import React, { useEffect, useRef, useState } from 'react';
import { Send, CheckCheck, ShieldAlert, Mic, Square } from 'lucide-react';
import { useSATSS } from '../context/SATSSContext';

interface CaseChatPanelProps {
  caseId: string;
  role: 'user' | 'driver';
  senderName: string;
  title?: string;
  quickMessages?: string[];
  dark?: boolean;
}

export const CaseChatPanel: React.FC<CaseChatPanelProps> = ({
  caseId,
  role,
  senderName,
  title = 'Live Emergency Chat',
  quickMessages = [],
  dark = false,
}) => {
  const { state, sendMessage } = useSATSS();
  const [text, setText] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const endRef = useRef<HTMLDivElement | null>(null);

  const messages = state.messages.filter(
    (m) => m.caseId === caseId && !m.text.startsWith('__CALL_')
  );

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSend = (e?: React.FormEvent, preset?: string) => {
    e?.preventDefault();
    const content = preset ?? text;
    if (!content.trim()) return;
    sendMessage(caseId, role, senderName, content);
    if (!preset) setText('');
  };

  const toggleRecording = async () => {
    if (isRecording && recorderRef.current) {
      recorderRef.current.stop();
      setIsRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' });
        stream.getTracks().forEach((t) => t.stop());
        const reader = new FileReader();
        reader.onloadend = () => {
          if (typeof reader.result === 'string') {
            sendMessage(caseId, role, senderName, `__AUDIO__:${reader.result}`);
          }
        };
        reader.readAsDataURL(blob);
      };
      rec.start();
      recorderRef.current = rec;
      setIsRecording(true);
    } catch {
      alert('Microphone permission denied or unavailable.');
    }
  };

  return (
    <div
      className={`flex flex-col rounded-2xl border overflow-hidden ${
        dark
          ? 'bg-slate-900 border-slate-800 text-slate-100'
          : 'bg-white border-slate-200 text-slate-900'
      }`}
    >
      <div
        className={`px-4 py-3 border-b flex items-center justify-between ${
          dark ? 'border-slate-800 bg-slate-900/80' : 'border-slate-100 bg-slate-50'
        }`}
      >
        <div>
          <h4 className="font-semibold text-sm">{title}</h4>
          <p className={`text-xs ${dark ? 'text-slate-400' : 'text-slate-500'}`}>
            Case Ref: {caseId} · Simulated Real-Time
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-subtle-ping" />
          Connected
        </span>
      </div>

      <div className="flex-1 max-h-64 min-h-44 overflow-y-auto p-3 space-y-2.5">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-xs text-slate-400 py-8">
            <ShieldAlert className="w-5 h-5 mb-1.5 opacity-60" />
            No messages yet. Start communicating securely.
          </div>
        ) : (
          messages.map((m) => {
            if (m.sender === 'system') {
              return (
                <div key={m.id} className="flex justify-center">
                  <div className="text-[11px] px-3 py-1 rounded-full bg-slate-100 text-slate-600 border border-slate-200 text-center max-w-[90%]">
                    {m.text}
                  </div>
                </div>
              );
            }
            const isMine = m.sender === role;
            return (
              <div key={m.id} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-xs shadow-sm ${
                    isMine
                      ? 'bg-blue-600 text-white rounded-br-sm'
                      : dark
                        ? 'bg-slate-800 text-slate-100 rounded-bl-sm'
                        : 'bg-slate-100 text-slate-800 rounded-bl-sm'
                  }`}
                >
                  <div className="font-semibold text-[10px] opacity-80 mb-0.5">{m.senderName}</div>
                  {m.text.startsWith('__AUDIO__:') ? (
                    <audio
                      controls
                      src={m.text.slice('__AUDIO__:'.length)}
                      className="h-8 max-w-[200px]"
                    />
                  ) : (
                    <div>{m.text}</div>
                  )}
                  <div className="flex items-center justify-end gap-1 text-[10px] opacity-75 mt-1">
                    {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    {isMine && <CheckCheck className="w-3 h-3" />}
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      {quickMessages.length > 0 && (
        <div className="px-3 pb-2 flex flex-wrap gap-1.5">
          {quickMessages.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => handleSend(undefined, q)}
              className="text-[11px] px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 transition cursor-pointer"
            >
              {q}
            </button>
          ))}
        </div>
      )}

      <form
        onSubmit={handleSend}
        className={`p-2.5 border-t flex items-center gap-2 ${
          dark ? 'border-slate-800' : 'border-slate-100'
        }`}
      >
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Type a message..."
          className={`flex-1 text-xs rounded-xl px-3 py-2 outline-none border ${
            dark
              ? 'bg-slate-800 border-slate-700 text-white placeholder:text-slate-400'
              : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-blue-500'
          }`}
        />
        <button
          type="button"
          onClick={toggleRecording}
          className={`p-2 rounded-xl text-white transition cursor-pointer ${
            isRecording ? 'bg-red-600 animate-pulse' : 'bg-slate-600 hover:bg-slate-700'
          }`}
          aria-label={isRecording ? 'Stop recording' : 'Record voice message'}
          title={isRecording ? 'Stop & send voice note' : 'Send voice message'}
        >
          {isRecording ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        </button>
        <button
          type="submit"
          className="p-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white transition cursor-pointer"
          aria-label="Send message"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};
