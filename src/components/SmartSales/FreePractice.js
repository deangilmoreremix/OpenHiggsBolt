'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';

/**
 * Free Practice mode — no OpenAI key, no Beam backend.
 * Scripted branching conversations with browser voice generation and speech recognition.
 * All scoring is local (rule-based), no AI calls.
 */

const INDUSTRIES = [
  { id: 'dentists', name: 'Dentists', buyer: 'Practice manager', offer: 'Family dental plan', painPoints: ['No-shows', 'Insurance claims', 'Staff scheduling'], stage: 'discovery', difficulty: 'beginner', openingLine: "Hi, I'm calling about your dental practice. Do you have a few minutes?" },
  { id: 'restaurants', name: 'Restaurants', buyer: 'Owner', offer: 'Online ordering system', painPoints: ['No-show reservations', 'Phone order errors', 'Staff turnover'], stage: 'objection-handling', difficulty: 'beginner', openingLine: "Good morning, I saw your restaurant online — do you take online orders yet?" },
  { id: 'real-estate', name: 'Real estate agents', buyer: 'Agent', offer: 'Virtual tour package', painPoints: ['Slow lead response', 'Empty listings', 'Competitor listings'], stage: 'discovery', difficulty: 'intermediate', openingLine: "Hi, I noticed your listing on Main Street — are you getting enough qualified viewings?" },
  { id: 'chiropractors', name: 'Chiropractors', buyer: 'Clinic owner', offer: 'Patient reactivation campaign', painPoints: ['Patient reactivation', 'Insurance billing', 'Appointment reminders'], stage: 'discovery', difficulty: 'beginner', openingLine: "Hi, is this Dr. Miller's office? I'm calling about patient reactivation." },
  { id: 'attorneys', name: 'Attorneys', buyer: 'Managing partner', offer: 'Client intake automation', painPoints: ['Missed calls', 'Intake errors', 'Billing disputes'], stage: 'objection-handling', difficulty: 'intermediate', openingLine: "Good afternoon. I'm calling about your firm's client intake process — may I speak with the managing partner?" },
  { id: 'accountants', name: 'Accountants', buyer: 'Partner', offer: 'Tax preparation software', painPoints: ['Seasonal workload', 'Software costs', 'Client onboarding'], stage: 'discovery', difficulty: 'beginner', openingLine: "Hi, I'm calling about tax season preparation — how are you handling client intake this year?" },
  { id: 'roofing', name: 'Roofing companies', buyer: 'Owner', offer: 'Lead generation system', painPoints: ['Seasonal demand', 'Storm damage leads', 'Crew scheduling'], stage: 'objection-handling', difficulty: 'intermediate', openingLine: "Hi, I saw your roofing ad — are you getting enough storm damage leads?" },
  { id: 'hvac', name: 'HVAC companies', buyer: 'Service manager', offer: 'Maintenance contract platform', painPoints: ['Emergency calls', 'Maintenance contracts', 'Technician scheduling'], stage: 'discovery', difficulty: 'intermediate', openingLine: "Hi, I'm calling about your HVAC service agreements — how many maintenance contracts do you have?" },
  { id: 'plumbers', name: 'Plumbers', buyer: 'Owner', offer: 'Emergency dispatch system', painPoints: ['Emergency call volume', 'Parts inventory', 'Technician availability'], stage: 'objection-handling', difficulty: 'beginner', openingLine: "Hi, I'm calling about your emergency plumbing service — do you offer 24/7 dispatch?" },
  { id: 'electricians', name: 'Electricians', buyer: 'Owner', offer: 'Safety inspection platform', painPoints: ['Safety compliance', 'Inspection scheduling', 'Material costs'], stage: 'discovery', difficulty: 'beginner', openingLine: "Good morning. I'm calling about electrical safety inspections — are you due for one?" },
  { id: 'auto-dealerships', name: 'Auto dealerships', buyer: 'Sales manager', offer: 'Service reminder system', painPoints: ['Service lane efficiency', 'Parts ordering', 'Customer retention'], stage: 'discovery', difficulty: 'intermediate', openingLine: "Hi, I'm calling about your service department — how are you handling service reminders?" },
  { id: 'auto-repair', name: 'Auto repair businesses', buyer: 'Shop owner', offer: 'Digital inspection tool', painPoints: ['Digital inspections', 'Estimate accuracy', 'Parts sourcing'], stage: 'discovery', difficulty: 'beginner', openingLine: "Hi, I'm calling about your auto repair shop — do you offer digital vehicle inspections?" },
  { id: 'beauty-salons', name: 'Beauty salons', buyer: 'Owner', offer: 'Booking platform', painPoints: ['Appointment no-shows', 'Product retail', 'Stylist scheduling'], stage: 'discovery', difficulty: 'beginner', openingLine: "Hi, I saw your salon online — do you take online bookings yet?" },
  { id: 'barbershops', name: 'Barbershops', buyer: 'Owner', offer: 'Appointment system', painPoints: ['Walk-in management', 'Chair rental', 'Product sales'], stage: 'discovery', difficulty: 'beginner', openingLine: "Hi, I'm calling about your barbershop's booking process — do you take appointments online?" },
  { id: 'fitness-centers', name: 'Fitness centers', buyer: 'Manager', offer: 'Member retention software', painPoints: ['Member churn', 'Class scheduling', 'Payment processing'], stage: 'objection-handling', difficulty: 'intermediate', openingLine: "Hi, I'm calling about member retention at your fitness center — what's your churn rate looking like?" },
  { id: 'personal-trainers', name: 'Personal trainers', buyer: 'Trainer', offer: 'Client management app', painPoints: ['Client scheduling', 'Payment collection', 'Workout programming'], stage: 'discovery', difficulty: 'beginner', openingLine: "Hi, I'm calling about your personal training business — how do you manage client scheduling?" },
  { id: 'medical-spas', name: 'Medical spas', buyer: 'Owner', offer: 'Treatment package system', painPoints: ['Package sales', 'Consultation booking', 'Product retail'], stage: 'discovery', difficulty: 'intermediate', openingLine: "Hi, I'm calling about your med spa's treatment packages — what's your most popular service?" },
  { id: 'landscaping', name: 'Landscaping companies', buyer: 'Owner', offer: 'Seasonal contract platform', painPoints: ['Seasonal demand', 'Crew scheduling', 'Equipment maintenance'], stage: 'discovery', difficulty: 'beginner', openingLine: "Hi, I'm calling about your landscaping business — do you offer seasonal contracts?" },
  { id: 'cleaning', name: 'Cleaning companies', buyer: 'Owner', offer: 'Recurring cleaning platform', painPoints: ['Client retention', 'Staff scheduling', 'Supply costs'], stage: 'discovery', difficulty: 'beginner', openingLine: "Hi, I'm calling about your cleaning business — do you offer recurring cleaning contracts?" },
  { id: 'e-commerce', name: 'E-commerce businesses', buyer: 'Owner', offer: 'Customer service platform', painPoints: ['Customer support volume', 'Returns processing', 'Cart abandonment'], stage: 'discovery', difficulty: 'intermediate', openingLine: "Hi, I'm calling about your e-commerce business — how are you handling customer support volume?" },
  { id: 'hotels', name: 'Hotels', buyer: 'Manager', offer: 'Guest management system', painPoints: ['Booking errors', 'Housekeeping scheduling', 'Guest complaints'], stage: 'discovery', difficulty: 'intermediate', openingLine: "Hi, I'm calling about your hotel's guest management — how are you handling booking errors?" },
  { id: 'insurance', name: 'Insurance agencies', buyer: 'Agent', offer: 'Policy management system', painPoints: ['Policy renewals', 'Claims processing', 'Client communication'], stage: 'objection-handling', difficulty: 'intermediate', openingLine: "Hi, I'm calling about your insurance agency — how are you handling policy renewals?" },
  { id: 'marketing', name: 'Marketing agencies', buyer: 'Owner', offer: 'Client reporting platform', painPoints: ['Client reporting', 'Campaign attribution', 'Staff utilization'], stage: 'discovery', difficulty: 'intermediate', openingLine: "Hi, I'm calling about your marketing agency — how do you handle client reporting?" },
  { id: 'coaches', name: 'Coaches', buyer: 'Coach', offer: 'Client booking system', painPoints: ['Session scheduling', 'Payment collection', 'Program delivery'], stage: 'discovery', difficulty: 'beginner', openingLine: "Hi, I'm calling about your coaching business — how do you manage client sessions?" },
  { id: 'consultants', name: 'Consultants', buyer: 'Owner', offer: 'Project management tool', painPoints: ['Project tracking', 'Client communication', 'Proposal generation'], stage: 'discovery', difficulty: 'intermediate', openingLine: "Hi, I'm calling about your consulting practice — how do you manage client projects?" },
];

const OBJECTIONS = [
  { id: 'too-expensive', label: 'Too expensive', response: 'I understand budget is a concern. Let me show you how this pays for itself in the first month.' },
  { id: 'no-budget', label: 'No available budget', response: 'Many of our clients started with a pilot program. Can we look at a smaller first step?' },
  { id: 'already-using', label: 'Already using another provider', response: "That's great — most of our clients were using another provider before they switched. What's one thing you wish your current provider did better?" },
  { id: 'send-info', label: 'Send me information', response: "Absolutely. What's the best email address, and what specific information would be most helpful to you?" },
  { id: 'need-to-think', label: 'Need to think about it', response: "Of course. Is there a specific part you'd like to discuss further before deciding?" },
  { id: 'partner-approval', label: 'Need partner approval', response: "Understandable. Can we schedule a brief call with both of you next week?" },
  { id: 'no-time', label: 'No time', response: "I know you're busy — can I take just 60 seconds to share the one thing that matters most?" },
  { id: 'previous-negative', label: 'Previous negative experience', response: "I'm sorry to hear that. What went wrong, and how can I make sure this is different?" },
  { id: 'concerned-results', label: 'Concerned about results', response: "Fair question. Can I share a specific result from a client similar to you?" },
  { id: 'interested-not-ready', label: 'Interested but not ready', response: "No problem. When would be a good time to follow up?" },
  { id: 'dont-understand', label: "Don't understand the value", response: "Let me simplify — here's the one thing most of our clients care about most." },
  { id: 'do-myself', label: 'Can do this myself', response: "Many clients started that way. What made you look for help in the first place?" },
];

const DIFFICULTIES = ['beginner', 'intermediate', 'advanced'];

function fillFillerWords(text: string): string {
  const fillers = ['um', 'uh', 'like', 'you know', 'actually', 'basically', 'seriously'];
  return fillers[Math.floor(Math.random() * fillers.length)];
}

export function FreePractice() {
  const [industry, setIndustry] = useState(INDUSTRIES[0]);
  const [difficulty, setDifficulty] = useState('beginner');
  const [stage, setStage] = useState(0);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [conversation, setConversation] = useState<Array<{ speaker: 'customer' | 'salesperson'; text: string; time: number }>>([]);
  const [score, setScore] = useState<number | null>(null);
  const [startTime, setStartTime] = useState<number | null>(null);
  const [objectionIndex, setObjectionIndex] = useState(0);
  const [voice, setVoice] = useState<string | null>(null);
  const [speakRate, setSpeakRate] = useState(1);
  const [speakPitch, setSpeakPitch] = useState(1);

  const synthRef = useRef(window.speechSynthesis);
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  const industryObj = INDUSTRIES.find((i) => i.id === industry.id) || INDUSTRIES[0];
  const currentObjection = OBJECTIONS[objectionIndex % OBJECTIONS.length];

  // Initialize speech recognition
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

  useEffect(() => {
    if (isListening && recognitionRef.current) {
      try {
        recognitionRef.current.start();
      } catch {
        setIsListening(false);
      }
    } else if (!isListening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }
  }, [isListening]);

  const speak = useCallback(
    (text: string) => {
      if (!synthRef.current) return;
      synthRef.current.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = speakRate;
      u.pitch = speakPitch;
      if (voice) {
        const v = synthRef.current.getVoices().find((v) => v.name === voice);
        if (v) u.voice = v;
      }
      u.onstart = () => setIsSpeaking(true);
      u.onend = () => setIsSpeaking(false);
      u.onerror = () => setIsSpeaking(false);
      utteranceRef.current = u;
      synthRef.current.speak(u);
    },
    [voice, speakRate, speakPitch]
  );

  useEffect(() => {
    if (typeof window !== 'undefined' && synthRef.current) {
      synthRef.current.onvoiceschanged = () => {
        const voices = synthRef.current.getVoices();
        if (voices.length > 0 && !voice) setVoice(voices[0].name);
      };
      synthRef.current.getVoices();
    }
  }, [voice]);

  const customerSpeak = useCallback(
    (text: string) => {
      setConversation((prev) => [...prev, { speaker: 'customer', text, time: Date.now() }]);
      speak(text);
    },
    [speak]
  );

  const addSalesperson = useCallback(
    (text: string) => {
      setConversation((prev) => [...prev, { speaker: 'salesperson', text, time: Date.now() }]);
      if (!startTime) setStartTime(Date.now());
      setTranscript('');
    },
    [startTime]
  );

  const nextBranch = useCallback(() => {
    const current = conversation[conversation.length - 1];
    if (!current || current.speaker !== 'salesperson') return;

    const lower = current.text.toLowerCase();
    let response = '';

    // Simple rule-based branching
    if (lower.includes('budget') || lower.includes('price') || lower.includes('cost')) {
      response = currentObjection.response;
      setObjectionIndex((o) => (o + 1) % OBJECTIONS.length);
    } else if (lower.includes('no') || lower.includes('not interested')) {
      response = 'I understand. May I ask what would need to change for this to be a priority?';
    } else if (lower.includes('yes') || lower.includes('interested')) {
      response = "Great! Can you tell me more about what you're looking for?";
    } else if (lower.includes('time') || lower.includes('busy')) {
      response = "I know you're busy — when would be a better time to call back?";
    } else if (lower.includes('partner') || lower.includes('spouse') || lower.includes('approve')) {
      response = "That's smart. Can we schedule a brief call with both of you?";
    } else if (lower.includes('think') || lower.includes('decide')) {
      response = "Of course. Is there anything specific you'd like more information about?";
    } else if (stage < 2) {
      response = "Can you tell me more about your current setup?";
      setStage((s) => s + 1);
    } else {
      response = "Thank you for your time. I'll send over some information and follow up next week.";
    }

    customerSpeak(response);
  }, [conversation, currentObjection, stage, customerSpeak]);

  const calculateScore = useCallback(() => {
    const salespersonMsgs = conversation.filter((m) => m.speaker === 'salesperson');
    const totalWords = salespersonMsgs.reduce((sum, m) => sum + m.text.split(/\s+/).length, 0);
    const durationSec = startTime ? (Date.now() - startTime) / 1000 : 60;
    const wpm = durationSec > 0 ? Math.round((totalWords / durationSec) * 60) : 0;
    const fillerCount = (conversation.filter((m) => m.speaker === 'salesperson').map((m) => m.text).join(' ').match(/\b(um|uh|like|you know|actually|basically)\b/gi) || []).length;
    const questionCount = (conversation.filter((m) => m.speaker === 'salesperson').map((m) => m.text).join(' ').match(/\?/g) || []).length;
    const closingCount = (conversation.filter((m) => m.speaker === 'salesperson').map((m) => m.text).join(' ').match(/\b(next step|follow up|appointment|schedule|call back)\b/gi) || []).length;

    // Score 0-100 based on metrics
    let score = 50;
    if (wpm >= 110 && wpm <= 160) score += 15;
    else if (wpm > 0) score += 5;
    if (questionCount >= 3) score += 15;
    else if (questionCount >= 1) score += 5;
    if (closingCount >= 1) score += 15;
    if (fillerCount <= 3) score += 10;
    else if (fillerCount <= 6) score += 5;
    score = Math.max(0, Math.min(100, score));
    setScore(score);
    return { wpm, fillerCount, questionCount, closingCount, score, durationSec };
  }, [conversation, startTime]);

  const resetCall = useCallback(() => {
    setConversation([]);
    setTranscript('');
    setScore(null);
    setStartTime(null);
    setStage(0);
    setObjectionIndex(0);
  }, []);

  const toggleListening = useCallback(() => {
    setIsListening((prev) => !prev);
  }, []);

  const handleSend = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const text = transcript.trim();
      if (!text) return;
      addSalesperson(text);
      setTimeout(() => nextBranch(), 1500);
    },
    [transcript, addSalesperson, nextBranch]
  );

  return (
    <div className="flex h-full w-full flex-col bg-[#0b0b0e] text-a100 overflow-hidden">
      <header className="h-16 border-b border-white/5 flex items-center justify-between px-6 bg-black/30 backdrop-blur bg-opacity-80 z-10">
        <div className="flex items-center gap-3">
          <div className="w-6 h-6 rounded-full bg-green-500 flex items-center justify-center text-black text-xs font-bold">
            🆓
          </div>
          <div>
            <h2 className="text-lg font-bold">Free Practice</h2>
            <p className="text-xs text-a400">Scripted practice · no AI key · no backend</p>
          </div>
        </div>
        <button
          onClick={resetCall}
          className="px-4 py-2 text-sm text-a400 hover:text-white transition-colors"
        >
          New call
        </button>
      </header>

      <div className="flex-1 overflow-y-auto p-4 md:p-6">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          {/* Left: conversation */}
          <div className="md:col-span-7 flex flex-col gap-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-white/80 uppercase tracking-wider">
                {industryObj.name} · {industryObj.buyer}
              </h3>
              <select
                value={industry.id}
                onChange={(e) => setIndustry(INDUSTRIES.find((i) => i.id === e.target.value) || INDUSTRIES[0])}
                className="bg-white/5 border border-white/10 rounded px-2 py-1 text-xs text-a100 focus:border-primary"
              >
                {INDUSTRIES.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name}
                  </option>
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
                <div
                  key={i}
                  className={`flex gap-3 mb-3 ${
                    m.speaker === 'salesperson' ? 'flex-row-reverse' : ''
                  }`}
                >
                  <div
                    className={`max-w-[80%] p-3 rounded-lg ${
                      m.speaker === 'salesperson'
                        ? 'bg-primary text-black text-right ml-auto'
                        : 'bg-white/10 text-white/90 mr-auto'
                    }`}
                  >
                    {m.text}
                    <span className="text-xs text-a500 block mt-1">{new Date(m.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right: controls */}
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
              {!isListening && transcript && (
                <p className="text-xs text-a400 mt-1">Ready to send. Press Send or Enter.</p>
              )}
            </div>

            <div className="bg-white/5 border border-white/10 rounded-lg p-4">
              <h4 className="text-sm font-bold text-white mb-3">Voice settings</h4>
              <div className="flex gap-2 mb-3">
                <select
                  value={voice || ''}
                  onChange={(e) => setVoice(e.target.value)}
                  className="flex-1 bg-white/5 border border-white/10 rounded px-3 py-2 text-sm text-a100"
                >
                  <option value="">Default voice</option>
                  {typeof window !== 'undefined' &&
                    window.speechSynthesis.getVoices().map((v) => (
                      <option key={v.name} value={v.name}>
                        {v.name} ({v.lang})
                      </option>
                    ))}
                </select>
                <button
                  onClick={() => {
                    synthRef.current.getVoices();
                  }}
                  className="px-3 py-2 rounded-lg text-sm text-a400 hover:text-white transition-colors"
                >
                  Refresh voices
                </button>
              </div>
              <div className="flex items-center gap-2">
                <label className="text-xs text-a400">Speed</label>
                <input
                  type="range"
                  min="0.5"
                  max="2"
                  step="0.1"
                  value={speakRate}
                  onChange={(e) => setSpeakRate(parseFloat(e.target.value))}
                  className="flex-1 accent-primary"
                />
                <span className="text-xs text-a400">{speakRate.toFixed(1)}x</span>
              </div>
            </div>

            <div className="bg-white/5 border border-white/10 rounded-lg p-4">
              <h4 className="text-sm font-bold text-white mb-3">Objection practice</h4>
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
                <h4 className="text-sm font-bold text-white mb-3">Call score</h4>
                <div className="text-2xl font-bold text-primary">{score}/100</div>
                <button
                  onClick={calculateScore}
                  className="mt-3 px-3 py-1.5 text-xs bg-white/5 border border-white/10 rounded hover:bg-white/10 transition-colors"
                >
                  Recalculate
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default FreePractice;
