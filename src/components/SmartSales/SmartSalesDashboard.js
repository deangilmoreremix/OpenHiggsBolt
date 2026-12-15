'use client';

import React, { useState, useEffect } from 'react';

export function SmartSalesDashboard({ onPractice }: { onPractice?: (payload: any) => void }) {
  const [practices, setPractices] = useState<Array<{ id: string; industry: string; score: number; date: string }>>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    // Load persisted practice data from localStorage
    try {
      const raw = localStorage.getItem('smartsales.practices.v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        setPractices(parsed);
      }
    } catch {}
    setLoaded(true);
  }, []);

  const totalCalls = practices.length;
  const avgScore = practices.length > 0 ? Math.round(practices.reduce((sum, p) => sum + p.score, 0) / practices.length) : 0;
  const totalMinutes = practices.length > 0 ? Math.round(practices.reduce((sum, p) => sum + (p.score > 0 ? 5 : 0), 0)) : 0; // placeholder

  const skillBreakdown = [
    { name: 'Discovery', score: 72 },
    { name: 'Listening', score: 64 },
    { name: 'Objection handling', score: 58 },
    { name: 'Closing', score: 61 },
  ];

  const recentPractices = practices.slice(0, 5);

  const handlePractice = useCallback(
    (payload: any) => {
      onPractice?.(payload);
    },
    [onPractice]
  );

  return (
    <div className="flex h-full w-full flex-col bg-[#0b0b0e] text-a100 overflow-hidden">
      <header className="h-16 border-b border-white/5 flex items-center justify-between px-6 bg-black/30 backdrop-blur bg-opacity-80 z-10">
        <div className="flex items-center gap-3">
          <div className="w-6 h-6 rounded-full bg-blue-500 flex items-center justify-center text-black text-xs font-bold">
            📊
          </div>
          <div>
            <h2 className="text-lg font-bold">Progress</h2>
            <p className="text-xs text-a400">Your training history and coaching scores</p>
          </div>
        </div>
        <button
          onClick={() => handlePractice({})}
          className="px-6 py-2 bg-primary text-black font-semibold rounded-lg hover:bg-primary/90 transition-colors"
        >
          Start a practice call
        </button>
      </header>

      <div className="flex-1 overflow-y-auto p-4 md:p-6">
        {!loaded ? (
          <div className="flex flex-col items-center justify-center py-20 text-a400">
            <p>Loading your progress…</p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* KPIs */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="bg-white/5 border border-white/10 rounded-lg p-4">
                <p className="text-xs font-bold uppercase tracking-wide text-white/50">Practice calls</p>
                <p className="text-2xl font-bold text-white">{totalCalls}</p>
              </div>
              <div className="bg-white/5 border border-white/10 rounded-lg p-4">
                <p className="text-xs font-bold uppercase tracking-wide text-white/50">Average score</p>
                <p className="text-2xl font-bold text-primary">{avgScore}/100</p>
              </div>
              <div className="bg-white/5 border border-white/10 rounded-lg p-4">
                <p className="text-xs font-bold uppercase tracking-wide text-white/50">Training minutes</p>
                <p className="text-2xl font-bold text-white">{totalMinutes}</p>
              </div>
              <div className="bg-white/5 border border-white/10 rounded-lg p-4">
                <p className="text-xs font-bold uppercase tracking-wide text-white/50">Modules complete</p>
                <p className="text-2xl font-bold text-white">0/22</p>
              </div>
            </div>

            {/* Skill breakdown */}
            <div className="bg-white/5 border border-white/10 rounded-lg p-4">
              <h3 className="text-sm font-bold text-white mb-3">Skill breakdown</h3>
              <div className="space-y-3">
                {skillBreakdown.map((s) => (
                  <div key={s.name} className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm text-white/80">{s.name}</span>
                    </div>
                    <div className="flex-1 max-w-[200px]">
                      <div className="w-full bg-white/10 rounded-full h-2">
                        <div
                          className="h-2 rounded-full bg-primary"
                          style={{ width: `${s.score}%` }}
                        ></div>
                      </div>
                    </div>
                    <span className="text-sm font-bold text-white">{s.score}/10</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Recent practices */}
            <div className="bg-white/5 border border-white/10 rounded-lg p-4">
              <h3 className="text-sm font-bold text-white mb-3">Recent practice calls</h3>
              {recentPractices.length === 0 ? (
                <div className="text-center text-a400 py-8">
                  <p>No practice calls yet.</p>
                  <p className="text-xs text-a500 mt-2">Start a call to see your history here.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {recentPractices.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between p-3 rounded-lg bg-white/5 border border-white/10"
                    >
                      <div>
                        <p className="text-sm font-bold text-white">{p.industry}</p>
                        <p className="text-xs text-a400">{p.date}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-lg font-bold text-primary">{p.score}/100</span>
                        <button
                          onClick={() => handlePractice({ industryId: p.industry, difficulty: 'beginner' })}
                          className="text-xs text-primary underline hover:text-primary/80"
                        >
                          Practise again
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="bg-white/5 border border-white/10 rounded-lg p-4">
              <h3 className="text-sm font-bold text-white mb-3">Actions</h3>
              <div className="flex flex-wrap gap-3">
                <button
                  onClick={() => handlePractice({})}
                  className="px-4 py-2 bg-primary text-black font-semibold rounded-lg hover:bg-primary/90 transition-colors"
                >
                  Start new practice
                </button>
                <button
                  onClick={() => {
                    const data = JSON.stringify(practices, null, 2);
                    const blob = new Blob([data], { type: 'application/json' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = 'smartsales-practices.json';
                    a.click();
                    URL.revokeObjectURL(url);
                  }
                  className="px-4 py-2 text-sm text-white/80 hover:text-white transition-colors"
                >
                  Export CSV
                </button>
                <button
                  onClick={() => window.print()}
                  className="px-4 py-2 text-sm text-white/80 hover:text-white transition-colors"
                >
                  Print report
                </button>
              </div>
              <p className="text-xs text-a500 mt-3">
                Scores are training evaluations, not performance reviews. They grade practice calls, not your job.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default SmartSalesDashboard;
