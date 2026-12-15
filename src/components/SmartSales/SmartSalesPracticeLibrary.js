'use client';

import React, { useState, useCallback } from 'react';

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
  { id: 'too-expensive', label: 'Too expensive' },
  { id: 'no-budget', label: 'No available budget' },
  { id: 'already-using', label: 'Already using another provider' },
  { id: 'send-info', label: 'Send me information' },
  { id: 'need-to-think', label: 'Need to think about it' },
  { id: 'partner-approval', label: 'Need partner approval' },
  { id: 'no-time', label: 'No time' },
  { id: 'previous-negative', label: 'Previous negative experience' },
  { id: 'concerned-results', label: 'Concerned about results' },
  { id: 'interested-not-ready', label: 'Interested but not ready' },
  { id: 'dont-understand', label: "Don't understand the value" },
  { id: 'do-myself', label: 'Can do this myself' },
];

const DIFFICULTIES = ['beginner', 'intermediate', 'advanced'];
const DIFFICULTY_LABELS = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' };
const STAGES = [['opening', 'Opening'], ['discovery', 'Discovery'], ['presentation', 'Presentation'], ['objection-handling', 'Objection handling'], ['pricing', 'Pricing'], ['closing', 'Closing']];
const STAGE_LABELS = Object.fromEntries(STAGES);

export function SmartSalesPracticeLibrary({ onPractice }: { onPractice?: (payload: any) => void }) {
  const [state, setState] = useState({
    search: '',
    industryId: 'all',
    difficulty: '',
    stage: '',
    objectionId: '',
    selectedIndustryId: '',
  });

  const [searchInput, setSearchInputValue] = useState('');

  const visible = INDUSTRIES.filter((i) => {
    if (state.industryId !== 'all' && i.id !== state.industryId) return false;
    if (state.difficulty && i.difficulty !== state.difficulty) return false;
    if (state.stage && i.stage !== state.stage) return false;
    if (state.objectionId && !i.painPoints.includes(state.objectionId)) return false;
    const q = state.search.trim().toLowerCase();
    if (!q) return true;
    return [i.name, i.description, i.buyer, i.offer, ...i.painPoints].join(' ').toLowerCase().includes(q);
  });

  const resetFilters = useCallback(() => {
    setState({
      search: '',
      industryId: 'all',
      difficulty: '',
      stage: '',
      objectionId: '',
      selectedIndustryId: '',
    });
    setSearchInputValue('');
  }, []);

  const selectIndustry = useCallback((id: string) => {
    setState((prev) => ({ ...prev, selectedIndustryId: prev.selectedIndustryId !== id ? id : '' }));
  }, []);

  const handleSearch = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchInputValue(e.target.value);
    setState((prev) => ({ ...prev, search: e.target.value }));
  }, []);

  return (
    <div className="flex h-full w-full flex-col bg-[#0b0b0e] text-a100 overflow-hidden">
      <header className="h-16 border-b border-white/5 flex items-center justify-between px-6 bg-black/30 backdrop-blur bg-opacity-80 z-10">
        <div className="flex items-center gap-3">
          <div className="w-6 h-6 rounded-full bg-green-500 flex items-center justify-center text-black text-xs font-bold">
            🏪
          </div>
          <div>
            <h2 className="text-lg font-bold">Practice library</h2>
            <p className="text-xs text-a400">25 industries · scripted branching conversations</p>
          </div>
        </div>
        <button
          onClick={resetFilters}
          className="px-4 py-2 text-sm text-a400 hover:text-white transition-colors"
        >
          Clear filters
        </button>
      </header>

      <div className="flex-1 overflow-y-auto p-4 md:p-6">
        <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-6">
          {/* Filters */}
          <div className="flex flex-col gap-4">
            <div className="bg-white/5 border border-white/10 rounded-lg p-4">
              <h4 className="text-sm font-bold text-white mb-3">Filters</h4>
              <div className="space-y-3">
                <div>
                  <label className="text-xs font-bold uppercase tracking-wide text-white/50 block mb-1">Search</label>
                  <input
                    type="search"
                    value={searchInput}
                    onChange={handleSearch}
                    placeholder="Industry, buyer, pain point…"
                    className="w-full bg-white/5 border border-white/10 rounded px-3 py-2 text-sm text-a100 focus:border-primary"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold uppercase tracking-wide text-white/50 block mb-1">Industry</label>
                  <select
                    value={state.industryId}
                    onChange={(e) => setState((prev) => ({ ...prev, industryId: e.target.value }))}
                    className="w-full bg-white/5 border border-white/10 rounded px-3 py-2 text-sm text-a100 focus:border-primary"
                  >
                    <option value="all">All {INDUSTRIES.length} industries</option>
                    {INDUSTRIES.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold uppercase tracking-wide text-white/50 block mb-1">Difficulty</label>
                  <div className="flex gap-2">
                    {DIFFICULTIES.map((d) => (
                      <button
                        key={d}
                        onClick={() => setState((prev) => ({ ...prev, difficulty: prev.difficulty === d ? '' : d }))}
                        className={`px-2 py-1 rounded text-xs font-bold transition-colors ${
                          state.difficulty === d
                            ? 'bg-primary text-black'
                            : 'border border-white/10 text-white/70 hover:border-white/30 hover:text-white'
                        }`}
                      >
                        {DIFFICULTY_LABELS[d]}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="text-xs font-bold uppercase tracking-wide text-white/50 block mb-1">Sales stage</label>
                  <div className="flex gap-2 flex-wrap">
                    {STAGES.map(([id, label]) => (
                      <button
                        key={id}
                        onClick={() => setState((prev) => ({ ...prev, stage: prev.stage === id ? '' : id }))}
                        className={`px-2 py-1 rounded text-xs font-bold transition-colors ${
                          state.stage === id
                            ? 'bg-primary text-black'
                            : 'border border-white/10 text-white/70 hover:border-white/30 hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="text-xs font-bold uppercase tracking-wide text-white/50 block mb-1">Objection</label>
                  <div className="flex gap-2 flex-wrap">
                    {OBJECTIONS.map((o) => (
                      <button
                        key={o.id}
                        onClick={() => setState((prev) => ({ ...prev, objectionId: prev.objectionId === o.id ? '' : o.id }))}
                        className={`px-2 py-1 rounded text-xs font-bold transition-colors ${
                          state.objectionId === o.id
                            ? 'bg-primary text-black'
                            : 'border border-white/10 text-white/70 hover:border-white/30 hover:text-white'
                        }`}
                      >
                        {o.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <div className="mt-4">
                <p className="text-xs font-bold uppercase tracking-wide text-white/50 mb-1">Results</p>
                <p className="text-sm text-a400">{visible.length} of {INDUSTRIES.length} industries</p>
              </div>
            </div>

            {/* Cards */}
            <div className="flex-1 min-w-0">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {visible.map((ind) => {
                  const selected = state.selectedIndustryId === ind.id;
                  return (
                    <button
                      key={ind.id}
                      onClick={() => selectIndustry(ind.id)}
                      className={`group relative rounded-xl border p-4 transition-colors ${
                        selected
                          ? 'bg-white/5 border-primary shadow-[0_0_20px_rgba(217,255,0,0.15)]'
                          : 'border-white/10 hover:border-white/20 hover:bg-white/5'
                      }`}
                    >
                      <div className="flex items-start justify-between mb-3">
                        <h3 className="text-lg font-bold text-white">{ind.name}</h3>
                        <span className={`px-2 py-0.5 rounded text-xs font-bold ${
                          ind.difficulty === 'beginner' ? 'bg-green-500/20 text-green-400' :
                          ind.difficulty === 'intermediate' ? 'bg-yellow-500/20 text-yellow-400' : 'bg-red-500/20 text-red-400'
                        }`}>
                          {DIFFICULTY_LABELS[ind.difficulty]}
                        </span>
                      </div>
                      <p className="text-sm text-a400 mb-3 line-clamp-2">{ind.offer}</p>
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-xs text-white/60">{ind.buyer}</span>
                        <span className="text-xs text-white/60">{STAGE_LABELS[ind.stage]}</span>
                      </div>
                      <div className="mt-auto pt-3 border-t border-white/10">
                        <button
                          onClick={() => {
                            selectIndustry(ind.id);
                            onPractice?.({ industryId: ind.id, objectionId: ind.painPoints[0], difficulty: ind.difficulty, stage: ind.stage });
                          }}
                          className="w-full py-2 rounded-lg bg-primary text-black font-semibold text-sm hover:bg-primary/90 transition-colors"
                        >
                          {selected ? 'Selected' : 'Practise this scenario'}
                        </button>
                      </div>
                    </button>
                  );
                })}
                {visible.length === 0 && (
                  <div className="flex flex-col items-center justify-center py-20 text-a400">
                    <p>No industries match your filters.</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default SmartSalesPracticeLibrary;
