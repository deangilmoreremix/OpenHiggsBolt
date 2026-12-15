'use client';

import React, { useState, useCallback } from 'react';

const TRACKS = ['beginner', 'intermediate', 'advanced'] as const;
const TRACK_LABELS = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' };

const LESSONS = [
  { id: 1, track: 'beginner' as const, title: 'Sales fundamentals', objective: 'Understand the core principles of selling smart video services.', example: 'A dentist needs patient reactivation, not just a website.', script: "Hi [Name], I help dentists get more patients through video. Do you have 5 minutes?", mistakes: ['Talking about features before benefits', 'Not asking about their business'], exercise: 'Record a 60-second intro call.', scenario: { industry: 'dentists', objection: 'too-expensive', difficulty: 'beginner' }, evaluation: ['Opening tone', 'Value proposition clarity'], next: 2 },
  { id: 2, track: 'beginner' as const, title: 'Identifying ideal customers', objective: 'Learn which businesses benefit most from smart video.', example: 'Dentists, real estate agents, and auto repair shops.', script: "We work with service businesses that rely on appointments.", mistakes: ['Targeting everyone', 'Ignoring purchase signals'], exercise: 'List 5 ideal customer profiles.', scenario: { industry: 'restaurants', objection: 'no-budget', difficulty: 'beginner' }, evaluation: ['Customer fit', 'Research depth'], next: 3 },
  { id: 3, track: 'beginner' as const, title: 'Prospect research', objective: 'Research a prospect before calling.', example: 'Check their website, reviews, and social media.', script: "I saw your 4.9-star review — congratulations.", mistakes: ['Calling cold without context', 'Mispronouncing the business name'], exercise: 'Research 3 prospects before calling.', scenario: { industry: 'real-estate', objection: 'send-info', difficulty: 'beginner' }, evaluation: ['Research quality', 'Personalization'], next: 4 },
  { id: 4, track: 'beginner' as const, title: 'Cold calling', objective: 'Master the cold call structure.', example: 'Permission-based opener: "Do you have 60 seconds?"', script: "Hi [Name], this is [Your Name] from [Company]. Do you have 60 seconds?", mistakes: ['Reading a script robotically', 'Not asking permission'], exercise: 'Make 5 cold calls.', scenario: { industry: 'chiropractors', objection: 'dont-understand', difficulty: 'beginner' }, evaluation: ['Opener strength', 'Permission asking'], next: 5 },
  { id: 5, track: 'beginner' as const, title: 'Cold email', objective: 'Write emails that get replies.', example: 'Short, personalized, one question at the end.', script: "Hi [Name], quick question about [Business] — are you happy with your current video strategy?", mistakes: ['Long emails', 'Multiple questions'], exercise: 'Write and send 3 cold emails.', scenario: { industry: 'attorneys', objection: 'send-info', difficulty: 'beginner' }, evaluation: ['Email brevity', 'Personalization'], next: 6 },
  { id: 6, track: 'beginner' as const, title: 'Personalized video outreach', objective: 'Use video to stand out in outreach.', example: 'Record a 30-second video mentioning their business by name.', script: "Hi [Name], I made this short video just for [Business] — here's why.", mistakes: ['Generic video content', 'Poor audio quality'], exercise: 'Record 1 personalized video.', scenario: { industry: 'auto-dealerships', objection: 'already-using', difficulty: 'beginner' }, evaluation: ['Video relevance', 'Audio quality'], next: 7 },
  { id: 7, track: 'beginner' as const, title: 'Discovery calls', objective: 'Uncover the prospect\'s real problems.', example: "What's the biggest challenge with your current process?", script: "Tell me about your current video setup — what works and what doesn't?", mistakes: ['Pitching too early', 'Asking yes/no questions'], exercise: 'Conduct a 15-minute discovery call.', scenario: { industry: 'hvac', objection: 'interested-not-ready', difficulty: 'intermediate' }, evaluation: ['Question quality', 'Active listening'], next: 8 },
  { id: 8, track: 'beginner' as const, title: 'Asking better questions', objective: 'Use open-ended questions to uncover needs.', example: "How does [problem] affect your revenue?", script: "What happens when a lead doesn't book an appointment?", mistakes: ['Leading questions', 'Too many questions at once'], exercise: 'Ask 5 open-ended questions in a call.', scenario: { industry: 'plumbers', objection: 'need-to-think', difficulty: 'intermediate' }, evaluation: ['Question type', 'Listening'], next: 9 },
  { id: 9, track: 'beginner' as const, title: 'Identifying business problems', objective: 'Connect their problem to your solution.', example: 'No-shows cost money — here\'s the math.', script: "If 5 patients no-show per week at $150 each, that's $3,900/month lost.", mistakes: ['Assuming the problem', 'Not quantifying impact'], exercise: 'Identify 3 problems for a prospect.', scenario: { industry: 'dentists', objection: 'concerned-results', difficulty: 'intermediate' }, evaluation: ['Problem identification', 'Impact quantification'], next: 10 },
  { id: 10, track: 'beginner' as const, title: 'Presenting solutions', objective: 'Present your solution as the answer to their problem.', example: "Our video platform reduces no-shows by 40%.", script: "Here's how our video reminders solve your no-show problem.", mistakes: ['Feature dumping', 'Not connecting to their problem'], exercise: 'Present a solution to a mock prospect.', scenario: { industry: 'auto-repair', objection: 'dont-understand', difficulty: 'intermediate' }, evaluation: ['Solution relevance', 'Clarity'], next: 11 },
  { id: 11, track: 'intermediate' as const, title: 'Value-based selling', objective: 'Sell outcomes, not features.', example: 'Not "we have video reminders" but "you keep 20% more patients."', script: "This isn't about video — it's about keeping patients you've already paid to acquire.", mistakes: ['Focusing on features', 'Not quantifying value'], exercise: 'Reframe a feature as a value outcome.', scenario: { industry: 'beauty-salons', objection: 'too-expensive', difficulty: 'intermediate' }, evaluation: ['Outcome focus', 'Value quantification'], next: 12 },
  { id: 12, track: 'intermediate' as const, title: 'Pricing services', objective: 'Present pricing confidently.', example: "Our package is $497/month — less than one missed patient.", script: "The investment is $497/month. Given your average patient value, one retained patient covers this.", mistakes: ['Apologizing for price', 'Offering discounts too quickly'], exercise: 'Present pricing for a mock scenario.', scenario: { industry: 'fitness-centers', objection: 'no-budget', difficulty: 'intermediate' }, evaluation: ['Price confidence', 'Value anchoring'], next: 13 },
  { id: 13, track: 'intermediate' as const, title: 'Handling objections', objective: 'Handle common objections confidently.', example: "'It's too expensive' → 'Compared to what?'", script: "I understand. Many of our clients said the same thing — until they saw the ROI.", mistakes: ['Getting defensive', 'Not acknowledging the concern'], exercise: 'Role-play 5 objection scenarios.', scenario: { industry: 'medical-spas', objection: 'dont-understand', difficulty: 'intermediate' }, evaluation: ['Objection handling', 'Empathy'], next: 14 },
  { id: 14, track: 'intermediate' as const, title: 'Negotiation', objective: 'Negotiate terms without giving away value.', example: "I can't discount, but I can add onboarding support.", script: "I can't reduce the price, but I can include setup and training at no extra cost.", mistakes: ['Discounting immediately', 'Not trading concessions'], exercise: 'Negotiate a contract scenario.', scenario: { industry: 'landscaping', objection: 'partner-approval', difficulty: 'advanced' }, evaluation: ['Negotiation skill', 'Value preservation'], next: 15 },
  { id: 15, track: 'intermediate' as const, title: 'Closing', objective: 'Ask for the business.', example: "Shall we start with the pilot program?", script: "Based on what we've discussed, shall we start with the 3-month pilot?", mistakes: ['Not asking for the sale', 'Being pushy'], exercise: 'Practice 5 different closing lines.', scenario: { industry: 'cleaning', objection: 'interested-not-ready', difficulty: 'advanced' }, evaluation: ['Closing confidence', 'Timing'], next: 16 },
  { id: 16, track: 'intermediate' as const, title: 'Following up', objective: 'Follow up without being annoying.', example: "I'm just checking in — any thoughts on our proposal?", script: "Hi [Name], just following up on our conversation. Any questions?", mistakes: ['Not following up', 'Too many follow-ups'], exercise: 'Create a follow-up sequence.', scenario: { industry: 'e-commerce', objection: 'need-partner-approval', difficulty: 'advanced' }, evaluation: ['Follow-up timing', 'Persistence'], next: 17 },
  { id: 17, track: 'advanced' as const, title: 'Upselling', objective: 'Sell additional services to existing clients.', example: "Add video testimonials to your package.", script: "Since you love the reminders, would you like video testimonials too?", mistakes: ['Upselling too early', 'Not connecting to value'], exercise: 'Create an upsell offer for a client.', scenario: { industry: 'hotels', objection: 'dont-understand', difficulty: 'advanced' }, evaluation: ['Upsell timing', 'Relevance'], next: 18 },
  { id: 18, track: 'advanced' as const, title: 'Recurring revenue', objective: 'Build predictable recurring revenue.', example: "Monthly video packages instead of one-off projects.", script: "Instead of one project, how about a monthly video retainer?", mistakes: ['One-off pricing', 'No retention plan'], exercise: 'Design a recurring offer.', scenario: { industry: 'insurance', objection: 'do-myself', difficulty: 'advanced' }, evaluation: ['Recurring model', 'Client retention'], next: 19 },
  { id: 19, track: 'advanced' as const, title: 'Agency sales', objective: 'Sell smart video as an agency service.', example: "We manage your video marketing so you don't have to.", script: "We handle everything — scripting, filming, editing, publishing.", mistakes: ['Overpromising', 'Not defining scope'], exercise: 'Create an agency service package.', scenario: { industry: 'marketing', objection: 'partner-approval', difficulty: 'advanced' }, evaluation: ['Package clarity', 'Scope definition'], next: 20 },
  { id: 20, track: 'advanced' as const, title: 'Software sales', objective: 'Sell software subscriptions.', example: "Our platform is $99/month per user.", script: "The platform is $99/month — that's less than $3/day.", mistakes: ['Complex pricing', 'No free trial'], exercise: 'Present a software subscription.', scenario: { industry: 'consultants', objection: 'too-expensive', difficulty: 'advanced' }, evaluation: ['Pricing clarity', 'Trial offer'], next: 21 },
  { id: 21, track: 'advanced' as const, title: 'SmartVideo reseller sales', objective: 'Sell SmartVideo as a reseller.', example: "White-label our platform under your brand.", script: "You can resell our platform under your own brand.", mistakes: ['Not understanding margins', 'No support plan'], exercise: 'Create a reseller offer.', scenario: { industry: 'marketing', objection: 'do-myself', difficulty: 'advanced' }, evaluation: ['Reseller margins', 'Support plan'], next: 22 },
  { id: 22, track: 'advanced' as const, title: 'White-label software sales', objective: 'Sell white-label software.', example: "Your brand, our technology.", script: "Your clients see your brand — we handle the technology behind the scenes.", mistakes: ['Not defining support boundaries', 'Unclear pricing'], exercise: 'Create a white-label offer.', scenario: { industry: 'consultants', objection: 'too-expensive', difficulty: 'advanced' }, evaluation: ['White-label positioning', 'Support clarity'], next: null },
];

export function SmartSalesAcademy({ onPractice }: { onPractice?: (payload: any) => void }) {
  const [activeTrack, setActiveTrack] = useState<Track>('beginner');
  const [activeId, setActiveId] = useState<number | null>(1);
  const [completed, setCompleted] = useState<Record<number, boolean>>({});
  const [checks, setChecks] = useState<Record<number, boolean>>({});
  const [feedback, setFeedback] = useState<{ lessonId: number; index: number; correct: boolean } | null>(null);

  type Track = typeof TRACKS[number];

  const trackLessons = useCallback((track: Track) => LESSONS.filter((l) => l.track === track), []);
  const stats = useCallback((track: Track) => {
    const lessons = trackLessons(track);
    const done = lessons.filter((l) => completed[l.id]).length;
    return { done, total: lessons.length, percent: total > 0 ? Math.round((done / total) * 100) : 0 };
  }, [completed]);

  useEffect(() => {
    // Load persisted progress
    try {
      const raw = localStorage.getItem('smartsales.academy.v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.completed) setCompleted(parsed.completed);
        if (parsed.checks) setChecks(parsed.checks);
        if (TRACKS.includes(parsed.activeTrack)) setActiveTrack(parsed.activeTrack);
        if (parsed.activeLesson) setActiveId(parsed.activeLesson);
      }
    } catch {}
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('smartsales.academy.v1', JSON.stringify({ completed, checks, activeTrack, activeId }));
    } catch {}
  }, [completed, checks, activeTrack, activeId]);

  const openTrack = useCallback((track: Track) => {
    setActiveTrack(track);
    const lessons = trackLessons(track);
    const resume = lessons.find((l) => !completed[l.id]) || lessons[0];
    setActiveId(resume ? resume.id : null);
    setFeedback(null);
  }, [completed, trackLessons]);

  const openLesson = useCallback((id: number) => {
    setActiveId(id);
    setFeedback(null);
  }, []);

  const toggleComplete = useCallback(() => {
    if (!activeId) return;
    setCompleted((prev) => ({ ...prev, [activeId]: !prev[activeId] }));
  }, [activeId]);

  const answerCheck = useCallback((index: number) => {
    if (!activeId) return;
    const lesson = LESSONS.find((l) => l.id === activeId)!;
    const correct = lesson.knowledgeCheck.options[index] === lesson.knowledgeCheck.answer;
    setChecks((prev) => ({ ...prev, [activeId]: prev[activeId] || correct }));
    setFeedback({ lessonId: activeId, index, correct });
  }, [activeId]);

  const startPractice = useCallback((lesson: any) => {
    onPractice?.({ lessonId: lesson.id, track: lesson.track, practice: lesson.practice });
  }, [onPractice]);

  const lesson = activeId ? LESSONS.find((l) => l.id === activeId) : null;

  return (
    <div className="flex h-full w-full flex-col bg-[#0b0b0e] text-a100 overflow-hidden">
      <header className="h-16 border-b border-white/5 flex items-center justify-between px-6 bg-black/30 backdrop-blur bg-opacity-80 z-10">
        <div className="flex items-center gap-3">
          <div className="w-6 h-6 rounded-full bg-green-500 flex items-center justify-center text-black text-xs font-bold">
            🎓
          </div>
          <div>
            <h2 className="text-lg font-bold">Sales Academy</h2>
            <p className="text-xs text-a400">22 modules · beginner to advanced</p>
          </div>
        </div>
        <button
          onClick={() => setCompleted({})}
          className="px-4 py-2 text-sm text-a400 hover:text-white transition-colors"
        >
          Reset progress
        </button>
      </header>

      <div className="flex-1 overflow-y-auto p-4 md:p-6">
        <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-6">
          {/* Track selector */}
          <div className="flex flex-col gap-4">
            <h3 className="text-sm font-bold text-white/80 uppercase tracking-wider">Tracks</h3>
            <div className="flex flex-wrap gap-2">
              {TRACKS.map((t) => (
                <button
                  key={t}
                  onClick={() => openTrack(t)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${
                    activeTrack === t
                      ? 'bg-primary text-black'
                      : 'border border-white/10 text-white/70 hover:border-white/30 hover:text-white'
                  }`}
                >
                  {TRACK_LABELS[t]}
                </button>
              ))}
            </div>

            <h3 className="text-sm font-bold text-white/80 uppercase tracking-wider mt-6">Modules</h3>
            <div className="flex flex-col gap-1">
              {trackLessons(activeTrack).map((l) => {
                const done = Boolean(completed[l.id]);
                return (
                  <button
                    key={l.id}
                    onClick={() => openLesson(l.id)}
                    className={`flex w-full items-start gap-3 rounded-xl p-3 text-left text-sm transition-colors ${
                      activeId === l.id
                        ? 'bg-primary/10 text-white border border-primary'
                        : done
                        ? 'text-white/90'
                        : 'text-white/75 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <span className={`flex-none w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                      done ? 'bg-primary text-black' : 'bg-white/5 border border-white/10 text-a400'
                    }`}>
                      {done ? '✓' : l.id}
                    </span>
                    <span className="min-w-0 truncate">{l.title}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Lesson detail */}
          <div className="flex-1 min-w-0 bg-white/5 border border-white/10 rounded-lg p-6">
            {lesson ? (
              <div className="flex flex-col gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-white/45">
                    Module {lesson.number} of {LESSONS.length} · {TRACK_LABELS[lesson.track]}
                  </p>
                  <h2 className="text-xl font-bold text-white">{lesson.title}</h2>
                  <p className="text-primary font-semibold">{lesson.objective}</p>
                </div>
                <div className="space-y-4">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wide text-white/50 mb-2">The lesson</h4>
                    <p className="text-sm text-white/80 leading-relaxed">{lesson.lesson}</p>
                  </div>
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wide text-white/50 mb-2">Worked example</h4>
                    <p className="text-sm text-white/80 leading-relaxed">{lesson.example}</p>
                  </div>
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wide text-white/50 mb-2">Recommended script</h4>
                    <blockquote className="rounded-lg border-l-2 border-primary bg-white/5 p-4 text-sm italic text-white/80">
                      "{lesson.script}"
                    </blockquote>
                  </div>
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wide text-white/50 mb-2">Common mistakes</h4>
                    <ul className="list-disc pl-5 text-sm text-white/80 space-y-1">
                      {lesson.mistakes.map((m, i) => (
                        <li key={i}>{m}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wide text-white/50 mb-2">Your exercise</h4>
                    <p className="text-sm text-white/80 leading-relaxed">{lesson.exercise}</p>
                  </div>
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wide text-white/50 mb-2">Practice scenario</h4>
                    <p className="text-sm text-white/80">{lesson.scenario.industry} · {lesson.scenario.objection} · {lesson.scenario.difficulty}</p>
                    <button
                      onClick={() => startPractice(lesson)}
                      disabled={!onPractice}
                      className="mt-3 px-4 py-2 bg-primary text-black font-semibold rounded-lg hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                      Practise this scenario
                    </button>
                  </div>
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wide text-white/50 mb-2">Knowledge check</h4>
                    <p className="text-sm text-white/80">{lesson.knowledgeCheck.question}</p>
                    <div className="flex flex-col gap-2">
                      {lesson.knowledgeCheck.options.map((opt, i) => (
                        <button
                          key={i}
                          onClick={() => answerCheck(i)}
                          className={`w-full text-left rounded-lg p-2.5 text-sm transition-colors ${
                            feedback && feedback.lessonId === activeId && feedback.index === i
                              ? feedback.correct
                                ? 'bg-primary/10 border border-primary text-primary'
                                : 'bg-red-500/10 border border-red-500/30 text-red-400'
                              : 'bg-white/5 border border-white/10 text-white/80 hover:bg-white/10'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                      {feedback && feedback.lessonId === activeId && (
                        <p className={`mt-2 text-sm font-bold ${feedback.correct ? 'text-primary' : 'text-red-400'}`}>
                          {feedback.correct ? 'Correct!' : 'Not quite.'}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-20 text-a400">
                <p>No lesson selected</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default SmartSalesAcademy;
