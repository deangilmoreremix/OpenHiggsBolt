'use client';

/**
 * SmartSales AI — Interactive sales simulator
 * Scripted branching conversations without OpenAI
 */

import React, { useState, useCallback } from 'react';

const INDUSTRIES = [
  { id: 'dentists', name: 'Dentists', buyer: 'Practice manager', painPoints: ['No-shows', 'Insurance claims'], openingLine: "Hi, I'm calling about your dental practice." },
  { id: 'restaurants', name: 'Restaurants', buyer: 'Owner', offer: 'Online ordering', painPoints: ['No-shows', 'Phone errors'], openingLine: "Good morning, I saw your restaurant online." },
  { id: 'real-estate', name: 'Real estate', buyer: 'Agent', offer: 'Virtual tours', painPoints: ['Slow leads', 'Empty listings'], openingLine: "Hi, I noticed your listing — are you getting qualified viewings?" },
  { id: 'chiropractors', name: 'Chiropractors', buyer: 'Clinic owner', offer: 'Patient reactivation', painPoints: ['Patient retention', 'Insurance billing'], openingLine: "Hi, is this Dr. Miller's office? Calling about patient reactivation." },
  { id: 'attorneys', name: 'Attorneys', buyer: 'Managing partner', offer: 'Client intake', painPoints: ['Missed calls', 'Intake errors'], openingLine: "Good afternoon. Calling about your firm's client intake." },
];

const OBJECTIONS = [
  { id: 'too-expensive', label: 'Too expensive', response: 'I understand budget is a concern. Let me show ROI.' },
  { id: 'no-budget', label: 'No budget', response: 'Many clients started with a pilot program.' },
  { id: 'already-using', label: 'Already using provider', response: "That's great. What's one thing you wish your provider did better?" },
  { id: 'send-info', label: 'Send me info', response: "Absolutely. What email and what info would help most?" },
  { id: 'need-to-think', label: 'Need to think', response: "Of course. Is there a specific part you'd like to discuss?" },
  { id: 'partner-approval', label: 'Need partner approval', response: "Understandable. Can we schedule a call with both of you?" },
  { id: 'no-time', label: 'No time', response: "I know you're busy — can I take 60 seconds for the key point?" },
  { id: 'previous-negative', label: 'Previous negative experience', response: "I'm sorry to hear that. What went wrong?" },
  { id: 'concerned-results', label: 'Concerned about results', response: "Fair question. Can I share a result from a similar client?" },
  { id: 'interested-not-ready', label: 'Interested but not ready', response: "No problem. When would be a good time to follow up?" },
  { id: 'dont-understand', label: "Don't understand value", response: "Let me simplify — here's the one thing clients care about most." },
  { id: 'do-myself', label: 'Can do this myself', response: "Many clients started that way. What made you look for help?" },
];

export function PracticeSimulator({ onComplete }: { onComplete?: (score: number) => void }) {
  const [industry, setIndustry] = useState(INDUSTRIES[0]);
  const [difficulty, setDifficulty] = useState<'beginner' | 'intermediate' | 'advanced'>('beginner');
  const [stage, setStage] = useState(0);
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [conversation, setConversation] = useState<Array<{ speaker: 'customer' | 'salesperson'; text: string }>>([]);
  const [score, setScore] = useState<number | null>(null);
  const [objectionIndex, setObjectionIndex] = useState(0);

  const industryObj = INDUSTRIES.find((i) => i.id === industry.id) || INDUSTRIES[0];
  const currentObjection = OBJECTIONS[objectionIndex % OBJECTIONS.length];

  const synthRef = useRef(window.speechSynthesis);
  const recognitionRef = useRef<SpeechRecognition | null>(null);

  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      const rec = new SpeechRecognition();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = 'en-US';
      rec.onresult = (event) => {
        let final = '';
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          if (result.isFinal) final += result[0].transcript;
          else interim += result[0].transcript;
        }
        setTranscript(final || interim);
      };
      rec.onerror = () => setIsListening(false);
      rec.onend = () => setIsListening(false);
      recognitionRef.current = rec;
    }
  }, []);

  const speak = useCallback((text: string) => {
    if (!synthRef.current) return;
    synthRef.current.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.onstart = () => setIsSpeaking(true);
    u.onend = () => setIsSpeaking(false);
    synthRef.current.speak(u);
  }, []);

  const addSalesperson = useCallback((text: string) => {
    setConversation((prev) => [...prev, { speaker: 'salesperson', text, time: Date.now() }]);
    speak(text);
  }, [speak]);

  const customerSpeak = useCallback((text: string) => {
    setConversation((prev) => [...prev, { speaker: 'customer', text, time: Date.now() }]);
    speak(text);
  }, [speak]);

  const nextBranch = useCallback(() => {
    const current = conversation[conversation.length - 1];
    if (!current || current.speaker !== 'salesperson') return;

    const lower = current.text.toLowerCase();
    let response = '';

    if (lower.includes('budget') || lower.includes('price') || lower.includes('cost')) {
      response = currentObjection.response;
      setObjectionIndex((o) => (o + 1) % OBJECTIONS.length);
    } else if (lower.includes('no') || lower.includes('not interested')) {
      response = 'I understand. May I ask what would need to change?';
    } else if (lower.includes('yes') || lower.includes('interested')) {
      response = "Great! Can you tell me more about what you're looking for?";
    } else if (lower.includes('time') || lower.includes('busy')) {
      response = "I know you're busy — when would be a better time?";
    } else if (stage < 2) {
      response = "Can you tell me more about your current setup?";
      setStage((s) => s + 1);
    } else {
      response = "Thank you for your time. I'll send information and follow up next week.";
    }

    customerSpeak(response);
  }, [conversation, currentObjection, stage, customerSpeak]);

  const handleSend = useCallback((e: React.FormEvent) => {
    e.preventDefault();
    const text = transcript.trim();
    if (!text) return;
    setConversation((prev) => [...prev, { speaker: 'salesperson', text, time: Date.now() }]);
    setTranscript('');
    setTimeout(() => nextBranch(), 1500);
  }, [transcript, nextBranch]);

  const toggleListening = useCallback(() => {
    setIsListening((prev) => !prev);
  }, []);

  if (!recognitionRef.current) {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      const rec = new SpeechRecognition();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = 'en-US';
      rec.onresult = (event) => {
        let final = '';
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          if (result.isFinal) final += result[0].transcript;
          else interim += result[0].transcript;
        }
        setTranscript(final || interim);
      };
      rec.onerror = () => setIsListening(false);
      rec.onend = () => setIsListening(false);
      recognitionRef.current = rec;
    }
  }

  return (
    <div className="flex h-full w-full flex-col bg-[#0b0b0e] text-a100 overflow-hidden">
      <header className="h-16 border-b border-white/5 flex items-center justify-between px-6 bg-black/30 backdrop-blur bg-opacity-80 z-10">
        <div className="flex items-center gap-3">
          <div className="w-6 h-6 rounded-full bg-green-500 flex items-center justify-center text-black text-xs font-bold">
            🎭
          </div>
          <div>
            <h2 className="text-lg font-bold">Sales Simulator</h2>
            <p className="text-xs text-a400">Scripted branching conversations — no AI key required</p>
          </div>
        </div>
        <button
          onClick={() => {
            setConversation([]);
            setTranscript('');
            setScore(null);
            setStage(0);
            setObjectionIndex(0);
          }}
          className="px-4 py-2 text-sm text-a400 hover:text-white transition-colors"
        >
          New simulation
        </button>
      </header>

      <div className="flex-1 overflow-y-auto p-4 md:p-6">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          <div className="md:col-span-7 flex flex-col gap-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-white/80 uppercase tracking-wider">
                {industry.name} · {industry.buyer}
              </h3>
              <select
                value={industry.id}
                onChange={(e) => setIndustry(INDUSTRIES.find((i) => i.id === e.target.value) || INDUSTRIES[0])}
                className="bg-white/5 border border-white/10 rounded px-2 py-1 text-xs text-a100 focus:border-primary"
              >
                {INDUSTRIES.map((i) => (
                  <option key={i.id} value={i.id}>{i.name}</option>
                ))}
              </select>
            </div>
            <div className="flex-1 min-h-[300px] bg-white/5 border border-white/10 rounded-lg p-4 overflow-y-auto">
              {conversation.length === 0 && (
                <div className="text-center text-a400 py-8">
                  <p>Click the microphone and start the conversation.</p>
                  <p className="text-xs text-a500 mt-2">Say "hello" to begin.</p>
                </div>
              )}
              {conversation.map((m, i) => (
                <div key={i} className={`flex gap-3 mb-3 ${m.speaker === 'salesperson' ? 'flex-row-reverse' : ''}`}>
                  <div
                    className={`max-w-[80%] p-3 rounded-lg ${
                      m.speaker === 'salesperson'
                        ? 'bg-primary text-black text-right ml-auto'
                        : 'bg-white/10 text-white/90 mr-auto'
                    }`}
                  >
                    {m.text}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="md:col-span-5 flex flex-col gap-4">
            <div className="bg-white/5 border border-white/10 rounded-lg p-4">
              <h4 className="text-sm font-bold text-white mb-3">Conversation</h4>
              <div className="flex gap-2 mb-3">
                <button
                  onClick={toggleListening}
                  className={`flex-1 py-2 rounded-lg font-medium transition-colors ${
                    isListening
                      ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                      : 'bg-white/5 border border-white/10 text-a100 hover:bg-white/10'
                  }`}
                >
                  {isListening ? '⏹ Stop listening' : '🎤 Start listening'}
                </button>
                <button
                  onClick={handleSend}
                  disabled={!transcript.trim()}
                  className="px-4 py-2 rounded-lg font-medium disabled:opacity-50 disabled:cursor-not-allowed transition-colors bg-primary text-black hover:bg-primary/90"
                >
                  Send
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={transcript}
                  onChange={(e) => setTranscript(e.target.value)}
                  placeholder="Type your response…"
                  className="flex-1 bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-a100 focus:border-primary"
                />
              </div>
              {isListening && <p className="text-xs text-green-400 mt-1">Listening… speak now.</p>}
            </div>

            <div className="bg-white/5 border border-white/10 rounded-lg p-4">
              <h4 className="text-sm font-bold text-white mb-3">Objection Practice</h4>
              <p className="text-xs text-a400 mb-2">Current: {currentObjection.label}</p>
              <button
                onClick={() => setObjectionIndex((o) => (o + 1) % OBJECTIONS.length)}
                className="px-3 py-1.5 text-xs bg-white/5 border border-white/10 rounded hover:bg-white/10 transition-colors"
              >
                Next objection
              </button>
            </div>

            {score !== null && (
              <div className="bg-white/5 border border-white/10 rounded-lg p-4">
                <h4 className="text-sm font-bold text-white mb-3">Call Score</h4>
                <div className="text-2xl font-bold text-primary">{score}/100</div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default PracticeSimulator;
