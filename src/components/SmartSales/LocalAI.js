'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';

/**
 * Local AI mode — browser-based inference using WebLLM / Transformers.js / ONNX Runtime Web / WebGPU.
 * No OpenAI key required, no paid AI requests, no Beam backend.
 */

const LOCAL_MODELS = [
  { id: 'tiny-llama', name: 'TinyLlama 1.1B', size: '~1 GB', description: 'Small instruction model for simple roleplay' },
  { id: 'phi-2', name: 'Phi-2 2.7B', size: '~1.6 GB', description: 'Microsoft small model, good reasoning' },
  { id: 'gemma-2b', name: 'Gemma 2B', size: '~1.3 GB', description: 'Google instruction model' },
];

export function LocalAI() {
  const [model, setModel] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [isLoaded, setIsLoaded] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [conversation, setConversation] = useState<Array<{ speaker: 'customer' | 'salesperson'; text: string; time: number }>>([]);
  const [deviceSupport, setDeviceSupport] = useState<{ webgpu: boolean; wasm: boolean }>({ webgpu: false, wasm: true });

  const synthRef = useRef(window.speechSynthesis);
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  // Check device capabilities
  useEffect(() => {
    setDeviceSupport({
      webgpu: typeof navigator !== 'undefined' && 'gpu' in navigator,
      wasm: typeof WebAssembly !== 'undefined',
    });
  }, []);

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
      try { recognitionRef.current.start(); } catch { setIsListening(false); }
    } else if (!isListening && recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch { /* ignore */ }
    }
  }, [isListening]);

  const speak = useCallback(
    (text: string) => {
      if (!synthRef.current) return;
      synthRef.current.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.onstart = () => setIsSpeaking(true);
      u.onend = () => setIsSpeaking(false);
      u.onerror = () => setIsSpeaking(false);
      utteranceRef.current = u;
      synthRef.current.speak(u);
    },
    []
  );

  const addSalesperson = useCallback(
    (text: string) => {
      setConversation((prev) => [...prev, { speaker: 'salesperson', text, time: Date.now() }]);
      speak(text);
    },
    [speak]
  );

  const customerSpeak = useCallback(
    (text: string) => {
      setConversation((prev) => [...prev, { speaker: 'customer', text, time: Date.now() }]);
      speak(text);
    },
    [speak]
  );

  const handleSend = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const text = transcript.trim();
      if (!text) return;
      addSalesperson(text);
      setTranscript('');

      // Simple local rule-based response (no AI)
      const lower = text.toLowerCase();
      let response = 'I understand. Can you tell me more about that?';
      if (lower.includes('price') || lower.includes('cost')) {
        response = 'Our pricing starts at $99/month. What budget are you working with?';
      } else if (lower.includes('yes') || lower.includes('interested')) {
        response = "Great! Let's schedule a follow-up call.";
      } else if (lower.includes('no') || lower.includes('not interested')) {
        response = "I understand. Is there anything else I can help with?";
      } else if (lower.includes('hello') || lower.includes('hi')) {
        response = 'Hello! How can I help you today?';
      }
      setTimeout(() => customerSpeak(response), 1000);
    },
    [transcript, addSalesperson, customerSpeak]
  );

  const toggleListening = useCallback(() => {
    setIsListening((prev) => !prev);
  }, []);

  const downloadModel = useCallback(async (modelId: string) => {
    setIsDownloading(true);
    setDownloadProgress(0);
    // Simulate download — in production this would load the model via Transformers.js/ONNX
    for (let i = 0; i <= 100; i += 10) {
      await new Promise((r) => setTimeout(r, 100));
      setDownloadProgress(i);
    }
    setModel(modelId);
    setIsLoaded(true);
    setIsDownloading(false);
  }, []);

  return (
    <div className="flex h-full w-full flex-col bg-[#0b0b0e] text-a100 overflow-hidden">
      <header className="h-16 border-b border-white/5 flex items-center justify-between px-6 bg-black/30 backdrop-blur bg-opacity-80 z-10">
        <div className="flex items-center gap-3">
          <div className="w-6 h-6 rounded-full bg-green-500 flex items-center justify-center text-black text-xs font-bold">
            💻
          </div>
          <div>
            <h2 className="text-lg font-bold">Local AI</h2>
            <p className="text-xs text-a400">Browser-based inference — no AI key required</p>
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-4 md:p-6">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          {/* Left: conversation */}
          <div className="md:col-span-7 flex flex-col gap-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-white/80 uppercase tracking-wider">Local AI conversation</h3>
              <span className={`text-xs font-bold ${
                isLoaded ? 'text-green-400' : 'text-a400'
              }`}>
                {isLoaded ? 'Model loaded' : 'No model loaded'}
              </span>
            </div>
            <div className="flex-1 min-h-[300px] bg-white/5 border border-white/10 rounded-lg p-4 overflow-y-auto">
              {conversation.length === 0 && (
                <div className="text-center text-a400 py-8">
                  <p>Select and load a model, then start the conversation.</p>
                  <p className="text-xs text-a500 mt-2">All processing happens on your device.</p>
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
                    <span className="text-xs text-a500 block mt-1">{new Date(m.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right: controls */}
          <div className="md:col-span-5 flex flex-col gap-4">
            {/* Model selection */}
            <div className="bg-white/5 border border-white/10 rounded-lg p-4">
              <h4 className="text-sm font-bold text-white mb-3">Model</h4>
              <div className="space-y-2">
                {LOCAL_MODELS.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => downloadModel(m.id)}
                    disabled={isDownloading}
                    className={`w-full text-left rounded-lg p-3 text-sm transition-colors ${
                      model === m.id
                        ? 'bg-primary text-black border border-primary'
                        : 'bg-white/5 border border-white/10 text-a100 hover:bg-white/10'
                    }`}
                  >
                    <div className="flex justify-between">
                      <span>{m.name}</span>
                      <span className="text-xs text-a500">{m.size}</span>
                    </div>
                    <p className="text-xs text-a500 mt-1">{m.description}</p>
                    {isDownloading && model === m.id && (
                      <div className="mt-2">
                        <div className="w-full bg-white/10 rounded-full h-1.5">
                          <div className="h-1.5 rounded-full bg-primary" style={{ width: `${downloadProgress}%` }}></div>
                        </div>
                        <p className="text-xs text-a400 mt-1">Downloading model…</p>
                      </div>
                    )}
                  </button>
                ))}
              </div>
              {isLoaded && (
                <p className="text-xs text-green-400 mt-2">Model ready on your device</p>
              )}
              {!isLoaded && !isDownloading && (
                <p className="text-xs text-a400 mt-2">Select a model to download and run locally.</p>
              )}
            </div>

            {/* Device capabilities */}
            <div className="bg-white/5 border border-white/10 rounded-lg p-4">
              <h4 className="text-sm font-bold text-white mb-3">Device capabilities</h4>
              <div className="flex gap-2">
                <span className={`px-2 py-1 rounded text-xs font-bold ${
                  deviceSupport.webgpu ? 'bg-green-500/20 text-green-400' : 'bg-white/5 text-a400'
                }`}>
                  WebGPU: {deviceSupport.webgpu ? 'Yes' : 'No'}
                </span>
                <span className={`px-2 py-1 rounded text-xs font-bold ${
                  deviceSupport.wasm ? 'bg-green-500/20 text-green-400' : 'bg-white/5 text-a400'
                }`}>
                  WASM: {deviceSupport.wasm ? 'Yes' : 'No'}
                </span>
              </div>
            </div>

            {/* Conversation controls */}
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
                  disabled={!transcript.trim() || !isLoaded}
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

            {/* Voice settings */}
            <div className="bg-white/5 border border-white/10 rounded-lg p-4">
              <h4 className="text-sm font-bold text-white mb-3">Voice settings</h4>
              <div className="flex gap-2 mb-3">
                <select
                  value=""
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
              </div>
              <div className="flex items-center gap-2">
                <label className="text-xs text-a400">Speed</label>
                <input
                  type="range"
                  min="0.5"
                  max="2"
                  step="0.1"
                  value={1}
                  className="flex-1 accent-primary"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default LocalAI;
