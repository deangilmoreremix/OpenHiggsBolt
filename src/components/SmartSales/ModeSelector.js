'use client';

import { useState } from 'react';

export function ModeSelector({ mode, onModeChange }: { mode: 'free' | 'local' | 'advanced'; onModeChange: (m: 'free' | 'local' | 'advanced') => void }) {
  const modes = [
    {
      id: 'free' as const,
      title: 'Free Practice',
      subtitle: 'Practise without an AI API key',
      badge: 'No AI credits required',
      desc: 'Scripted conversations, browser voices, local scoring. Runs entirely in your browser — no Beam backend wakes up.',
    },
    {
      id: 'local' as const,
      title: 'Local AI',
      subtitle: 'Use your device to generate conversations',
      badge: 'Runs on your device',
      desc: 'Browser-based AI inference with WebGPU/WASM. Model download required on first use. Model caching keeps it fast.',
    },
    {
      id: 'advanced' as const,
      title: 'Advanced AI',
      subtitle: 'Use your configured OpenAI provider',
      badge: 'OpenAI usage required',
      desc: 'Full Décroche experience: AI-powered conversations, scenario generation, advanced coaching and team management.',
    },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {modes.map((m) => {
        const active = mode === m.id;
        return (
          <button
            key={m.id}
            onClick={() => onModeChange(m.id)}
            className={`rounded-xl border p-4 flex flex-col gap-3 transition-colors ${
              active
                ? 'border-primary bg-primary/10 shadow-[0_0_20px_rgba(217,255,0,0.15)]'
                : 'border-white/10 bg-white/5 hover:border-white/20 hover:text-white'
            }`}
          >
            <div className="flex items-start gap-2">
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                active ? 'bg-primary text-black' : 'bg-white/5 border border-white/10'
              }`}>
                {m.id === 'free' && <span className="text-xs font-bold">🆓</span>}
                {m.id === 'local' && <span className="text-xs font-bold">💻</span>}
                {m.id === 'advanced' && <span className="text-xs font-bold">⚡</span>}
              </div>
              <span className="ml-2 text-xs font-bold text-white/40 uppercase tracking-wider">{m.badge}</span>
            </div>
            <h3 className="text-lg font-bold text-white">{m.title}</h3>
            <p className="text-sm text-a400 leading-relaxed">{m.desc}</p>
          </button>
        );
      })}
    </div>
  );
}
