import React, { useState } from 'react';
import { MessageCircle, X, Send, Bot } from 'lucide-react';
import type { EmergencyCase } from '../types/satss';

interface UserChatbotProps {
  activeCase: EmergencyCase | null;
}

interface BotMessage {
  id: string;
  sender: 'bot' | 'user';
  text: string;
}

export const UserChatbot: React.FC<UserChatbotProps> = ({ activeCase }) => {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<BotMessage[]>([
    {
      id: 'b1',
      sender: 'bot',
      text: 'Hi! I am the SATSS Assistant. I can help you use the 108 dialer, explain the reporting process, or check your case status. (Note: I do not provide medical diagnoses.)',
    },
  ]);

  const replyFor = (q: string): string => {
    const lower = q.toLowerCase();
    if (lower.includes('status') || lower.includes('where') || lower.includes('ambulance')) {
      if (!activeCase) {
        return 'You do not have an active emergency case yet. Dial 108 on the keypad to begin the simulated emergency report.';
      }
      return `Your case ${activeCase.id} is currently "${activeCase.status}". ${
        activeCase.assignedAmbulanceId
          ? `Assigned Ambulance: ${activeCase.assignedAmbulanceId}.${
              activeCase.etaMinutes ? ` Estimated arrival: ~${activeCase.etaMinutes} min.` : ''
            }`
          : 'Waiting for an available ambulance driver to accept the request.'
      }`;
    }
    if (lower.includes('hospital') || lower.includes('private')) {
      return 'SATSS exclusively displays verified Government Hospitals in Kamareddy (such as Government General Hospital Kamareddy, MCH Hospital, Government Medical College, PHC Rajampet, and CHC Bhiknoor). Private hospitals are excluded.';
    }
    if (lower.includes('how') || lower.includes('use') || lower.includes('dial') || lower.includes('108')) {
      return '1) Dial 108 and press Call. 2) Answer the 3 voice/text questions. 3) Confirm your location. 4) Press CONFIRM EMERGENCY. The Admin and Driver portals are notified in real time.';
    }
    if (lower.includes('first aid') || lower.includes('bleed') || lower.includes('pain') || lower.includes('medical')) {
      return 'I cannot give medical diagnoses or replace emergency professionals. Keep the scene safe, keep the person calm, and wait for the assigned ambulance crew.';
    }
    return 'I can help with: "case status", "how to use 108", "government hospitals", or "emergency process".';
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    const userText = input.trim();
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, sender: 'user', text: userText },
      { id: `b-${Date.now() + 1}`, sender: 'bot', text: replyFor(userText) },
    ]);
    setInput('');
  };

  return (
    <div className="fixed bottom-5 right-5 z-50">
      {open ? (
        <div className="w-80 bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col">
          <div className="bg-blue-600 text-white px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bot className="w-4 h-4" />
              <div>
                <div className="text-sm font-semibold">SATSS Helper Bot</div>
                <div className="text-[10px] text-blue-100">Simulation Support · No Diagnosis</div>
              </div>
            </div>
            <button
              onClick={() => setOpen(false)}
              className="p-1 rounded-lg hover:bg-blue-700 cursor-pointer"
              aria-label="Close chatbot"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="h-64 overflow-y-auto p-3 space-y-2 bg-slate-50">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs ${
                    m.sender === 'user'
                      ? 'bg-blue-600 text-white rounded-br-sm'
                      : 'bg-white text-slate-700 border border-slate-200 rounded-bl-sm'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}
          </div>
          <form onSubmit={handleSend} className="p-2 border-t border-slate-200 flex gap-2 bg-white">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about status or 108..."
              className="flex-1 text-xs px-3 py-2 rounded-xl border border-slate-200 outline-none focus:border-blue-500"
            />
            <button
              type="submit"
              className="p-2 rounded-xl bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
              aria-label="Send"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      ) : (
        <button
          onClick={() => setOpen(true)}
          className="w-13 h-13 rounded-full bg-blue-600 hover:bg-blue-700 text-white shadow-xl flex items-center justify-center transition transform hover:scale-105 cursor-pointer"
          aria-label="Open SATSS Chatbot"
        >
          <MessageCircle className="w-6 h-6" />
        </button>
      )}
    </div>
  );
};
