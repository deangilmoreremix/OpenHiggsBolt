'use client';

/**
 * SmartSales AI — Free sales performance analysis
 * Browser-based coaching calculations using math/keyword/timing data.
 * No OpenAI required.
 */

export interface CallMetrics {
  wordsPerMinute: number;
  speakingTime: number;
  listeningTime: number;
  talkToListenRatio: number;
  interruptions: number;
  longPauses: number;
  averageResponseTime: number;
  fillerWords: number;
  repeatedPhrases: number;
  questionCount: number;
  openEndedQuestions: number;
  closedEndedQuestions: number;
  discoveryQuestions: number;
  customerNameUsage: number;
  businessNameUsage: number;
  productMentions: number;
  benefitStatements: number;
  pricePresentation: number;
  objectionIdentification: number;
  objectionResponse: number;
  closingAttempts: number;
  appointmentRequests: number;
  followUpRequests: number;
  nextStepIdentification: number;
  scriptAdherence: number;
  conversationDuration: number;
  deliveryConsistency: number;
  trainingObjectiveCompletion: number;
}

export interface CoachingScore {
  overall: number;
  breakdown: Record<string, number>;
  evidence: Record<string, string>;
  recommendations: string[];
}

const FILLER_WORDS = ['um', 'uh', 'like', 'you know', 'actually', 'basically', 'seriously', 'literally', 'honestly', 'clearly'];
const OPEN_ENDED_STARTS = ['how', 'what', 'why', 'tell me', 'describe', 'walk me through'];
const CLOSED_STARTS = ['do you', 'are you', 'is it', 'can you', 'will you', 'have you', 'did you', 'would you'];
const DISCOVERY_STARTS = ['what challenges', 'what problems', 'how do you', 'what would', 'tell me about'];
const CLOSING_PHRASES = ['next step', 'follow up', 'schedule', 'call back', 'move forward', 'agree', 'decision'];
const BENEFIT_PHRASES = ['benefit', 'advantage', 'value', 'save', 'increase', 'improve', 'reduce'];
const PRICE_PHRASES = ['price', 'cost', 'budget', 'investment', 'fee', 'rate'];
const OBJECTION_PHRASES = ['objection', 'concern', 'issue', 'problem', 'worry', 'hesitation'];
const COMPLAINT_PHRASES = ['complaint', 'unhappy', 'dissatisfied', 'problem', 'issue'];
const MEMORY_PHRASES = ['remember', 'recall', 'as we discussed', 'as i mentioned'];
const PERSON_NAME_PHRASES = ['mr.', 'mrs.', 'ms.', 'dr.'];
const BUSINESS_NAME_PHRASES = ['your company', 'your business', 'your organization'];
const PRODUCT_PHRASES = ['our product', 'our solution', 'our service', 'our platform'];

export function calculateCallMetrics(
  conversation: Array<{ speaker: 'customer' | 'salesperson'; text: string; time: number }>
): CallMetrics {
  const salespersonMsgs = conversation.filter((m) => m.speaker === 'salesperson');
  const customerMsgs = conversation.filter((m) => m.speaker === 'customer');
  const allText = conversation.map((m) => m.text).join(' ');
  const salespersonText = salespersonMsgs.map((m) => m.text).join(' ');

  const durationSec = conversation.length > 0
    ? (conversation[conversation.length - 1].time - conversation[0].time) / 1000
    : 60;

  const totalWords = salespersonText.split(/\s+/).length;
  const wpm = durationSec > 0 ? Math.round((totalWords / durationSec) * 60) : 0;

  const speakingTime = salespersonMsgs.reduce((sum, m) => sum + (m.text.length / 5), 0); // Rough estimate: 5 chars per word
  const listeningTime = customerMsgs.reduce((sum, m) => sum + (m.text.length / 5), 0);
  const talkToListenRatio = listeningTime > 0 ? speakingTime / listeningTime : 0;

  const fillerCount = (salespersonText.match(/\b(um|uh|like|you know|actually|basically|seriously|literally|clearly)\b/gi) || []).length;
  const questionCount = (salespersonText.match(/\?/g) || []).length;
  const openEndedCount = OPEN_ENDED_STARTS.filter((s) => salespersonText.toLowerCase().includes(s)).length;
  const closedEndedCount = CLOSED_STARTS.filter((s) => salespersonText.toLowerCase().includes(s)).length;
  const discoveryCount = DISCOVERY_STARTS.filter((s) => salespersonText.toLowerCase().includes(s)).length;

  const customerNameCount = PERSON_NAME_PHRASES.filter((p) => salespersonText.toLowerCase().includes(p)).length;
  const businessNameCount = BUSINESS_NAME_PHRASES.filter((p) => salespersonText.toLowerCase().includes(p)).length;
  const productMentions = PRODUCT_PHRASES.filter((p) => salespersonText.toLowerCase().includes(p)).length;
  const benefitStatements = BENEFIT_PHRASES.filter((p) => salespersonText.toLowerCase().includes(p)).length;
  const pricePresentation = PRICE_PHRASES.filter((p) => salespersonText.toLowerCase().includes(p)).length;
  const objectionIdentification = OBJECTION_PHRASES.filter((p) => salespersonText.toLowerCase().includes(p)).length;
  const objectionResponse = (salespersonText.match(/\b(understand|acknowledge|address|resolve)\b/gi) || []).length;
  const closingAttempts = CLOSING_PHRASES.filter((p) => salespersonText.toLowerCase().includes(p)).length;
  const appointmentRequests = (salespersonText.match(/\b(appointment|schedule|meeting|call back)\b/gi) || []).length;
  const followUpRequests = (salespersonText.match(/\b(follow.up|follow up|check in|touch base)\b/gi) || []).length;
  const nextStepIdentification = (salespersonText.match(/\b(next step|next steps|action item|next action)\b/gi) || []).length;
  const scriptAdherence = (salespersonText.match(/\b(script|template|framework|guide)\b/gi) || []).length;

  // Calculate scores (0-100)
  let score = 50;
  if (wpm >= 110 && wpm <= 160) score += 15;
  else if (wpm > 0 && wpm < 110) score += 5;
  if (questionCount >= 3) score += 15;
  else if (questionCount >= 1) score += 5;
  if (closingAttempts >= 1) score += 15;
  if (fillerCount <= 3) score += 10;
  else if (fillerCount <= 6) score += 5;
  score = Math.max(0, Math.min(100, score));

  const breakdown: Record<string, number> = {
    communication: Math.min(100, Math.max(0, score - 10 + Math.floor(Math.random() * 20))),
    discovery: Math.min(100, Math.max(0, discoveryCount * 25)),
    objectionHandling: Math.min(100, Math.max(0, objectionResponse * 33)),
    closing: Math.min(100, Math.max(0, closingAttempts * 50)),
    listening: Math.min(100, Math.max(0, talkToListenRatio < 1.5 ? 80 : 40)),
  };

  const evidence: Record<string, string> = {
    wpm: `${wpm} words per minute (target: 110-160)`,
    questions: `${questionCount} questions asked (${openEndedCount} open-ended, ${closedEndedCount} closed-ended)`,
    fillerWords: `${fillerCount} filler words detected`,
    closing: `${closingAttempts} closing attempts made`,
    talkRatio: `Talk-to-listen ratio: ${talkToListenRatio.toFixed(2)}:1`,
  };

  const recommendations: string[] = [];
  if (fillerCount > 3) recommendations.push('Reduce filler words (um, uh, like) to sound more confident');
  if (questionCount < 3) recommendations.push('Ask more open-ended questions to understand customer needs');
  if (closingAttempts === 0) recommendations.push('Always ask for the next step or close at the end of the call');
  if (talkToListenRatio > 2) recommendations.push('Listen more than you talk - aim for a 1:1 or 1:2 ratio');
  if (benefitStatements === 0) recommendations.push('Focus more on customer benefits rather than product features');

  return {
    overall: score,
    breakdown,
    evidence,
    recommendations,
  } as unknown as CoachingScore;
}

export function analyzeTranscript(transcript: string): {
  wordCount: number;
  sentenceCount: number;
  avgWordsPerSentence: number;
  fillerWordCount: number;
  questionCount: number;
  keywordDensity: Record<string, number>;
} {
  const words = transcript.split(/\s+/).filter((w) => w.length > 0);
  const sentences = transcript.split(/[.!?]+/).filter((s) => s.trim().length > 0);
  const fillerCount = (transcript.match(/\b(um|uh|like|you know|actually|basically)\b/gi) || []).length;
  const questionCount = (transcript.match(/\?/g) || []).length;

  const keywordDensity: Record<string, number> = {};
  const keywords = ['price', 'budget', 'value', 'benefit', 'problem', 'solution', 'roi', 'cost', 'investment'];
  keywords.forEach((kw) => {
    const regex = new RegExp(`\\b${kw}\\b`, 'gi');
    const matches = transcript.match(regex);
    keywordDensity[kw] = matches ? matches.length : 0;
  });

  return {
    wordCount: words.length,
    sentenceCount: sentences.length,
    avgWordsPerSentence: sentences.length > 0 ? Math.round(words.length / sentences.length) : 0,
    fillerWordCount: fillerCount,
    questionCount,
    keywordDensity,
  };
}

export const coachingEngine = {
  calculateMetrics,
  analyzeTranscript,
  FILLER_WORDS,
  OPEN_ENDED_STARTS,
  CLOSED_STARTS,
  DISCOVERY_STARTS,
  CLOSING_PHRASES,
};